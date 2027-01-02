// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package controlclient

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const machineSessionUUIDVersion = 8

const (
	requestTimeout               = 15 * time.Second
	idleConnections              = 1
	maxControlResponseBytes      = 64 * 1024
	machineSessionIdentityDomain = "snapflow.guest-control.host-session"
)

type Client struct {
	http             *http.Client
	lifecycleHTTP    *http.Client
	transport        *http.Transport
	vsockSocket      string
	token            string
	machineSessionID string
	sessionMu        sync.Mutex
	session          *protocol.SessionResponse
}

func NewClient(vsockSocket, token string) (*Client, error) {
	if vsockSocket == "" {
		return nil, fmt.Errorf("instance control vsock path is required")
	}
	if token == "" {
		return nil, fmt.Errorf("instance control credential is required")
	}
	transport := vmsocket.HTTPTransport(vmsocket.VSockEndpoint(vsockSocket, protocol.Port))
	transport.DisableKeepAlives = false
	transport.MaxIdleConns = idleConnections
	transport.MaxIdleConnsPerHost = idleConnections
	transport.IdleConnTimeout = requestTimeout
	return &Client{
		http:             &http.Client{Transport: transport, Timeout: requestTimeout},
		lifecycleHTTP:    &http.Client{Transport: transport},
		transport:        transport,
		vsockSocket:      vsockSocket,
		token:            token,
		machineSessionID: stableMachineSessionID(token),
	}, nil
}

func stableMachineSessionID(token string) string {
	return uuid.NewHash(
		sha256.New(),
		uuid.NameSpaceOID,
		[]byte(machineSessionIdentityDomain+"\x00"+token),
		machineSessionUUIDVersion,
	).String()
}

func (c *Client) Close() {
	c.transport.CloseIdleConnections()
}

func (c *Client) PrepareFork(ctx context.Context) error {
	return c.post(ctx, guest.ProtocolPath(protocol.ForkPrepareRoute), nil)
}

func (c *Client) Session(ctx context.Context) (protocol.SessionResponse, error) {
	return c.ensureSession(ctx)
}

func (c *Client) Ready(ctx context.Context) error {
	return c.request(ctx, http.MethodGet, guest.ProtocolPath(protocol.ReadyRoute), nil)
}

func (c *Client) WorkloadReady(ctx context.Context) error {
	return c.request(ctx, http.MethodGet, guest.ProtocolPath(protocol.WorkloadReadyRoute), nil)
}

func (c *Client) ResumeAfterFork(ctx context.Context) error {
	return c.post(ctx, guest.ProtocolPath(protocol.ForkResumeRoute), nil)
}

func (c *Client) Restore(ctx context.Context, identity protocol.RestoredIdentity, workload *protocol.InitializeWorkloadRequest) (*Client, error) {
	restored, err := NewClient(c.vsockSocket, identity.AuthToken)
	if err != nil {
		return nil, err
	}
	request := protocol.RestoreRequest{Identity: identity, Workload: workload, Session: restored.sessionRequest()}
	if err := request.Validate(); err != nil {
		return nil, fmt.Errorf("validate restore request: %w", err)
	}
	var response protocol.RestoreResponse
	if err := c.send(ctx, c.http, http.MethodPost, guest.ProtocolPath(protocol.RestoreRoute), request, &response, ""); err != nil {
		return nil, err
	}
	if err := restored.adoptSession(response.Session); err != nil {
		return nil, fmt.Errorf("adopt restored guest session: %w", err)
	}
	if response.Session.InstanceID != identity.InstanceID || response.Session.GenerationID != identity.GenerationID {
		return nil, fmt.Errorf("restored guest session is not bound to the restored identity")
	}
	return restored, nil
}

func (c *Client) ApplySecrets(ctx context.Context, values map[string]string) error {
	request := protocol.ApplySecretsRequest{Values: values}
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate secret environment: %w", err)
	}
	return c.post(ctx, guest.ProtocolPath(protocol.SecretsApplyRoute), request)
}

func (c *Client) FreezeVolumes(ctx context.Context, mountPaths []string) error {
	request := protocol.FreezeVolumesRequest{MountPaths: mountPaths}
	if err := request.Validate(); err != nil {
		return fmt.Errorf("validate volume freeze: %w", err)
	}
	return c.post(ctx, guest.ProtocolPath(protocol.VolumesFreezeRoute), request)
}

func (c *Client) ThawVolumes(ctx context.Context) error {
	return c.post(ctx, guest.ProtocolPath(protocol.VolumesThawRoute), nil)
}

func (c *Client) RenewVolumeFreeze(ctx context.Context) error {
	return c.post(ctx, guest.ProtocolPath(protocol.VolumesFreezeRenewRoute), nil)
}

func (c *Client) post(ctx context.Context, path string, body any) error {
	return c.request(ctx, http.MethodPost, path, body)
}

func (c *Client) request(ctx context.Context, method, path string, body any) error {
	return c.exchange(ctx, c.http, method, path, body, nil)
}

func (c *Client) exchange(ctx context.Context, httpClient *http.Client, method, path string, body, destination any) error {
	session, err := c.ensureSession(ctx)
	if err != nil {
		return err
	}
	err = c.send(ctx, httpClient, method, path, body, destination, session.GuestSessionID)
	var problem *guest.ControlProblem
	if !errors.As(err, &problem) || problem.Code != protocol.GuestSessionInvalidCode {
		return err
	}
	c.dropSession(session.GuestSessionID)
	if session, err = c.ensureSession(ctx); err != nil {
		return err
	}
	return c.send(ctx, httpClient, method, path, body, destination, session.GuestSessionID)
}

func (c *Client) ensureSession(ctx context.Context) (protocol.SessionResponse, error) {
	c.sessionMu.Lock()
	defer c.sessionMu.Unlock()
	if c.session != nil {
		expiresAt, err := time.Parse(time.RFC3339Nano, c.session.ExpiresAt)
		if err == nil && time.Until(expiresAt) > protocol.SessionRenewalMargin {
			return *c.session, nil
		}
		c.session = nil
	}
	var response protocol.SessionResponse
	if err := c.send(ctx, c.http, http.MethodPost, guest.ProtocolPath(protocol.SessionRoute), c.sessionRequest(), &response, ""); err != nil {
		return protocol.SessionResponse{}, fmt.Errorf("negotiate guest control protocol: %w", err)
	}
	if err := c.verifySession(response); err != nil {
		return protocol.SessionResponse{}, err
	}
	return response, nil
}

func (c *Client) dropSession(guestSessionID string) {
	c.sessionMu.Lock()
	defer c.sessionMu.Unlock()
	if c.session != nil && c.session.GuestSessionID == guestSessionID {
		c.session = nil
	}
}

func (c *Client) sessionRequest() protocol.SessionRequest {
	return protocol.SessionRequest{
		ProtocolVersion:  guest.ProtocolVersion,
		MachineSessionID: c.machineSessionID,
	}
}

func (c *Client) adoptSession(response protocol.SessionResponse) error {
	c.sessionMu.Lock()
	defer c.sessionMu.Unlock()
	return c.verifySession(response)
}

func (c *Client) verifySession(response protocol.SessionResponse) error {
	if response.ProtocolVersion != guest.ProtocolVersion ||
		response.MachineSessionID != c.machineSessionID ||
		uuid.Validate(response.GuestSessionID) != nil ||
		response.BuildDigest == "" || response.BootID == "" ||
		response.InstanceID == "" || response.GenerationID == "" ||
		response.GuestPublicKey == "" || response.GuestKeyID == "" {
		return fmt.Errorf("guest control negotiation returned an invalid identity-bound session")
	}
	if err := protocol.VerifyGuestSessionResponse(response); err != nil {
		return fmt.Errorf("authenticate guest control session: %w", err)
	}
	c.session = &response
	return nil
}

func (c *Client) send(ctx context.Context, httpClient *http.Client, method, path string, body, destination any, guestSessionID string) error {
	request, err := c.newRequest(ctx, method, path, body, guestSessionID)
	if err != nil {
		return err
	}
	response, err := httpClient.Do(request)
	if err != nil {
		return fmt.Errorf("send instance control request %s: %w", path, err)
	}
	data, err := readControlResponse(response, path)
	if err != nil {
		return err
	}
	if response.StatusCode < http.StatusOK || response.StatusCode >= http.StatusMultipleChoices {
		return controlProblem(data, path, response.StatusCode)
	}
	if destination != nil {
		if err := json.Unmarshal(data, destination); err != nil {
			return fmt.Errorf("decode instance control response %s: %w", path, err)
		}
	}
	return nil
}

func (c *Client) newRequest(ctx context.Context, method, path string, body any, guestSessionID string) (*http.Request, error) {
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return nil, fmt.Errorf("encode instance control request: %w", err)
		}
		reader = bytes.NewReader(data)
	}
	request, err := http.NewRequestWithContext(ctx, method, "http://instance-control.internal"+path, reader)
	if err != nil {
		return nil, fmt.Errorf("create instance control request: %w", err)
	}
	if body != nil {
		request.Header.Set(protocol.ContentTypeHeader, protocol.ContentTypeJSON)
	}
	request.Header.Set(protocol.TokenHeader, c.token)
	if guestSessionID != "" {
		request.Header.Set(protocol.GuestSessionHeader, guestSessionID)
		request.Header.Set(protocol.MachineSessionHeader, c.machineSessionID)
	}
	return request, nil
}

func readControlResponse(response *http.Response, path string) ([]byte, error) {
	data, readErr := io.ReadAll(io.LimitReader(response.Body, maxControlResponseBytes+1))
	closeErr := response.Body.Close()
	if readErr != nil {
		return nil, fmt.Errorf("read instance control response %s: %w", path, readErr)
	}
	if closeErr != nil {
		return nil, fmt.Errorf("close instance control response %s: %w", path, closeErr)
	}
	if len(data) > maxControlResponseBytes {
		return nil, fmt.Errorf(
			"instance control response %s exceeds %d byte limit",
			path,
			maxControlResponseBytes,
		)
	}
	return data, nil
}

func controlProblem(data []byte, path string, status int) error {
	var problem protocol.Problem
	if err := json.Unmarshal(data, &problem); err != nil || problem.Code == "" || problem.Message == "" {
		return fmt.Errorf("instance control request %s returned %d with an invalid problem response", path, status)
	}
	return &guest.ControlProblem{
		Code: problem.Code, Message: problem.Message, Retryable: problem.Retryable,
		Status: status, Details: problem.Details,
	}
}
