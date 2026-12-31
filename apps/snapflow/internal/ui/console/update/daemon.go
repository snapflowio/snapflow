// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package update

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"path/filepath"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	daemonBaseURL           = "http://snapflow"
	daemonRequestTimeout    = 30 * time.Second
	maximumDaemonReplyBytes = 1 << 20
	probeDaemonOperation    = "reach the running Snapflow service"
	publishStatusOperation  = "report the machine's update status through the Snapflow service"
	prepareGuestOperation   = "prepare the update's guest platform through the Snapflow service"
	drainJobsOperation      = "wait for the machine's running jobs through the Snapflow service"
)

type daemonResponse struct {
	status int
	body   []byte
}

func (response daemonResponse) StatusCode() int { return response.status }

func (response daemonResponse) GetBody() []byte { return response.body }

type daemonChannel struct {
	http *http.Client
}

func newDaemonChannel(runtimeRoot string) *daemonChannel {
	socket := filepath.Join(runtimeRoot, contract.UpdateSocketName)
	transport := &http.Transport{DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, contract.UnixNetwork, socket)
	}}
	return &daemonChannel{http: &http.Client{Transport: transport}}
}

func (channel *daemonChannel) reachable(ctx context.Context) error {
	probe, cancel := context.WithTimeout(ctx, daemonRequestTimeout)
	defer cancel()
	return channel.call(probe, http.MethodGet, contract.HealthRoute, probeDaemonOperation, nil, nil)
}

func (channel *daemonChannel) prepareGuest(ctx context.Context, guest install.GuestChange, progress Progress) (resultErr error) {
	encoded, err := json.Marshal(contract.PrepareUpdateRequest{GuestReference: guest.Reference, ControlProtocol: guest.ControlProtocol})
	if err != nil {
		return fmt.Errorf("%s: encode request: %w", prepareGuestOperation, err)
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, daemonBaseURL+contract.UpdatePrepareRoute, bytes.NewReader(encoded))
	if err != nil {
		return fmt.Errorf("%s: %w", prepareGuestOperation, err)
	}
	request.Header.Set(contract.ContentTypeHeader, contract.ContentTypeJSON)
	response, err := channel.http.Do(request)
	if err != nil {
		return apierror.CheckResponse(prepareGuestOperation, nil, err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	if err := apierror.CheckResponse(prepareGuestOperation, daemonResponse{status: response.StatusCode}, nil); err != nil {
		return err
	}
	events := json.NewDecoder(response.Body)
	for {
		var event contract.PrepareUpdateEvent
		if err := events.Decode(&event); err != nil {
			return fmt.Errorf("%s: read progress: %w", prepareGuestOperation, err)
		}
		switch {
		case event.Failure != "":
			return fmt.Errorf("%s: %s", prepareGuestOperation, event.Failure)
		case event.Prepared:
			return nil
		case event.Download != nil:
			progress.Downloaded(*event.Download)
		}
	}
}

func (channel *daemonChannel) holdDrained(ctx context.Context, drained func()) (resultErr error) {
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, daemonBaseURL+contract.UpdateDrainRoute, http.NoBody)
	if err != nil {
		return fmt.Errorf("%s: %w", drainJobsOperation, err)
	}
	response, err := channel.http.Do(request)
	if err != nil {
		return apierror.CheckResponse(drainJobsOperation, nil, err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	if err := apierror.CheckResponse(drainJobsOperation, daemonResponse{status: response.StatusCode}, nil); err != nil {
		return err
	}
	var jobs contract.DrainedJobsResponse
	if err := json.NewDecoder(io.LimitReader(response.Body, maximumDaemonReplyBytes)).Decode(&jobs); err != nil {
		return fmt.Errorf("%s: decode response: %w", drainJobsOperation, err)
	}
	drained()
	<-ctx.Done()
	return nil
}

func (channel *daemonChannel) publish(ctx context.Context, status apiclient.MachineUpdateStatus) error {
	request, cancel := context.WithTimeout(ctx, daemonRequestTimeout)
	defer cancel()
	return channel.call(request, http.MethodPost, contract.UpdateStatusRoute, publishStatusOperation, status, nil)
}

func (channel *daemonChannel) call(
	ctx context.Context, method, route, operation string, input, output any,
) (resultErr error) {
	var body io.Reader
	if input != nil {
		encoded, err := json.Marshal(input)
		if err != nil {
			return fmt.Errorf("%s: encode request: %w", operation, err)
		}
		body = bytes.NewReader(encoded)
	}
	request, err := http.NewRequestWithContext(ctx, method, daemonBaseURL+route, body)
	if err != nil {
		return fmt.Errorf("%s: %w", operation, err)
	}
	if input != nil {
		request.Header.Set(contract.ContentTypeHeader, contract.ContentTypeJSON)
	}
	response, err := channel.http.Do(request)
	if err != nil {
		return apierror.CheckResponse(operation, nil, err)
	}
	defer func() { resultErr = errors.Join(resultErr, response.Body.Close()) }()
	payload, err := io.ReadAll(io.LimitReader(response.Body, maximumDaemonReplyBytes))
	if err != nil {
		return apierror.CheckResponse(operation, nil, err)
	}
	if err := apierror.CheckResponse(operation, daemonResponse{status: response.StatusCode, body: payload}, nil); err != nil {
		return err
	}
	if output == nil {
		return nil
	}
	if err := json.Unmarshal(payload, output); err != nil {
		return fmt.Errorf("%s: decode response: %w", operation, err)
	}
	return nil
}
