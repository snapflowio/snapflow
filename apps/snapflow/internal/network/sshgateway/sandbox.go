// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sshgateway

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/common-go/pkg/guestspec"
	"golang.org/x/crypto/ssh"
)

const (
	tcpForwardRequest           = "tcpip-forward"
	cancelTCPForwardRequest     = "cancel-tcpip-forward"
	streamLocalForwardRequest   = "streamlocal-forward@openssh.com"
	cancelStreamLocalRequest    = "cancel-streamlocal-forward@openssh.com"
	agentChannelType            = "auth-agent@openssh.com"
	forwardedTCPChannelType     = "forwarded-tcpip"
	forwardedStreamLocalChannel = "forwarded-streamlocal@openssh.com"
	channelTypeRefused          = "the SSH gateway does not relay this channel type"
	sandboxConnectionResource   = "sandbox SSH connection"
	clientConnectionResource    = "SSH server connection"
)

type sandboxBackend struct {
	service    *Service
	workloadID string
	client     ssh.Conn
	slots      chan struct{}
	work       sync.WaitGroup
	mu         sync.Mutex
	sandbox    ssh.Conn
	forwarding bool
	closed     bool
}

type sandboxConnection struct {
	ssh.Conn
	channels <-chan ssh.NewChannel
	requests <-chan *ssh.Request
}

var errConnectionClosed = errors.New("the SSH client connection is closed")

func newSandboxBackend(service *Service, workloadID string, client ssh.Conn) *sandboxBackend {
	return &sandboxBackend{
		service: service, workloadID: workloadID, client: client, slots: make(chan struct{}, maximumChannelsPerConnection),
	}
}

func (backend *sandboxBackend) open(ctx context.Context, channelType string, extraData []byte) (ssh.Channel, <-chan *ssh.Request, error) {
	sandbox, err := backend.connect(ctx)
	if err != nil {
		return nil, nil, err
	}
	channel, requests, err := sandbox.OpenChannel(channelType, extraData)
	if err == nil {
		return channel, requests, nil
	}
	if _, rejected := errors.AsType[*ssh.OpenChannelError](err); rejected {
		return nil, nil, err
	}
	backend.service.closeQuietly(ctx, sandboxConnectionResource, sandbox)
	backend.forget(ctx, sandbox)
	return nil, nil, fmt.Errorf("open sandbox SSH channel: %w", err)
}

func (backend *sandboxBackend) openOnClient(_ context.Context, channelType string, extraData []byte) (ssh.Channel, <-chan *ssh.Request, error) {
	return backend.client.OpenChannel(channelType, extraData)
}

func (backend *sandboxBackend) connect(ctx context.Context) (ssh.Conn, error) {
	backend.mu.Lock()
	defer backend.mu.Unlock()
	if backend.closed {
		return nil, errConnectionClosed
	}
	if backend.sandbox != nil {
		return backend.sandbox, nil
	}
	sandbox, err := backend.service.dialSandbox(ctx, backend.workloadID)
	if err != nil {
		return nil, err
	}
	backend.sandbox = sandbox
	backend.work.Go(func() { ssh.DiscardRequests(sandbox.requests) })
	backend.work.Go(func() {
		backend.serveSandboxChannels(ctx, sandbox.channels)
		backend.forget(ctx, sandbox)
	})
	return sandbox, nil
}

func (backend *sandboxBackend) serveSandboxChannels(ctx context.Context, channels <-chan ssh.NewChannel) {
	for newChannel := range channels {
		switch newChannel.ChannelType() {
		case agentChannelType, forwardedTCPChannelType, forwardedStreamLocalChannel:
			backend.relay(ctx, newChannel, backend.openOnClient)
		default:
			backend.service.reject(ctx, newChannel, ssh.UnknownChannelType, channelTypeRefused)
		}
	}
}

func (backend *sandboxBackend) relay(ctx context.Context, newChannel ssh.NewChannel, open channelOpener) {
	select {
	case backend.slots <- struct{}{}:
	default:
		backend.service.reject(ctx, newChannel, ssh.ResourceShortage, channelLimitExhausted)
		return
	}
	backend.work.Go(func() {
		defer func() { <-backend.slots }()
		backend.service.handleChannel(ctx, newChannel, open, backend.workloadID)
	})
}

func (backend *sandboxBackend) relayGlobalRequests(ctx context.Context, requests <-chan *ssh.Request) {
	for request := range requests {
		accepted, payload := false, []byte(nil)
		switch request.Type {
		case tcpForwardRequest, cancelTCPForwardRequest, streamLocalForwardRequest, cancelStreamLocalRequest:
			accepted, payload = backend.forward(ctx, request)
		default:
		}
		if !request.WantReply {
			continue
		}
		if err := request.Reply(accepted, payload); err != nil {
			backend.service.log.DebugContext(ctx, "Failed to reply to global SSH request", "requestType", request.Type, "error", err)
		}
	}
}

func (backend *sandboxBackend) forward(ctx context.Context, request *ssh.Request) (bool, []byte) {
	sandbox, err := backend.connect(ctx)
	if err == nil {
		var accepted bool
		var payload []byte
		if accepted, payload, err = sandbox.SendRequest(request.Type, request.WantReply, request.Payload); err == nil {
			backend.mu.Lock()
			backend.forwarding = backend.forwarding || accepted
			backend.mu.Unlock()
			return accepted, payload
		}
	}
	backend.service.log.WarnContext(ctx, "Could not relay an SSH forwarding request", "requestType", request.Type, "workloadID", backend.workloadID, "error", err)
	return false, nil
}

func (backend *sandboxBackend) forget(ctx context.Context, sandbox ssh.Conn) {
	backend.mu.Lock()
	if backend.sandbox == sandbox {
		backend.sandbox = nil
	}
	forwardsLost := backend.forwarding && !backend.closed
	backend.mu.Unlock()
	if forwardsLost {
		backend.service.closeQuietly(ctx, clientConnectionResource, backend.client)
	}
}

func (backend *sandboxBackend) close(ctx context.Context) {
	backend.mu.Lock()
	sandbox := backend.sandbox
	backend.sandbox, backend.closed = nil, true
	backend.mu.Unlock()
	if sandbox != nil {
		backend.service.closeQuietly(ctx, sandboxConnectionResource, sandbox)
	}
	backend.work.Wait()
}

func (s *Service) dialSandbox(ctx context.Context, workloadID string) (*sandboxConnection, error) {
	target, err := s.runtime.GuestServiceTarget(ctx, workloadID, guestspec.SSHService)
	if err != nil {
		return nil, fmt.Errorf("resolve sandbox SSH service: %w", err)
	}
	if target.DialContext == nil {
		return nil, errors.New("sandbox SSH service has no dial transport")
	}
	if target.Credential == "" {
		return nil, errors.New("sandbox SSH service credential is unavailable")
	}
	clientConfig := &ssh.ClientConfig{
		User:            sshSandboxUser,
		Auth:            []ssh.AuthMethod{ssh.Password(target.Credential)},
		HostKeyCallback: acceptGuestServiceHostKey,
		Timeout:         sshDialTimeout,
	}
	dialContext, cancel := context.WithTimeout(ctx, sshDialTimeout)
	defer cancel()
	connection, err := target.DialContext(dialContext, "tcp", guestspec.SSHService)
	if err != nil {
		return nil, fmt.Errorf("dial sandbox SSH service: %w", err)
	}
	if err := connection.SetDeadline(time.Now().Add(sshDialTimeout)); err != nil {
		return nil, errors.Join(fmt.Errorf("set sandbox SSH handshake deadline: %w", err), connection.Close())
	}
	clientConnection, channels, requests, err := ssh.NewClientConn(connection, guestspec.SSHService, clientConfig)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("handshake with sandbox SSH service: %w", err), connection.Close())
	}
	if err := connection.SetDeadline(time.Time{}); err != nil {
		return nil, errors.Join(fmt.Errorf("clear sandbox SSH deadline: %w", err), clientConnection.Close())
	}
	return &sandboxConnection{Conn: clientConnection, channels: channels, requests: requests}, nil
}

func grantRevoked(err error) bool {
	if apierror.HasCode(err, sshAccessInvalidCode) {
		return true
	}
	for _, status := range []int{http.StatusForbidden, http.StatusNotFound, http.StatusGone} {
		if apierror.HasStatus(err, status) {
			return true
		}
	}
	return false
}

func acceptGuestServiceHostKey(string, net.Addr, ssh.PublicKey) error {
	return nil
}
