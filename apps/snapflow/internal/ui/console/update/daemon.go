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
	"github.com/snapflowio/snapflow/internal/network/control"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const (
	daemonBaseURL           = "http://snapflow"
	daemonRequestMargin     = 5 * time.Second
	daemonRequestTimeout    = control.LongPollTimeout + daemonRequestMargin
	daemonProbeTimeout      = 2 * time.Second
	maximumDaemonReplyBytes = 1 << 20
	probeDaemonOperation    = "reach the running Snapflow service"
	publishStatusOperation  = "report the machine's update status through the Snapflow service"
	daemonDrainOperation    = "request Snapflow update drain through the Snapflow service"
	daemonInspectOperation  = "inspect the machine's allocated work through the Snapflow service"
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
	return &daemonChannel{http: &http.Client{Transport: transport, Timeout: daemonRequestTimeout}}
}

func (channel *daemonChannel) reachable(ctx context.Context) error {
	probeContext, cancel := context.WithTimeout(ctx, daemonProbeTimeout)
	defer cancel()
	return channel.call(probeContext, http.MethodGet, contract.HealthRoute, probeDaemonOperation, nil, nil)
}

func (channel *daemonChannel) requestDrain(ctx context.Context) (*apiclient.Machine, error) {
	var machine apiclient.Machine
	if err := channel.call(ctx, http.MethodPost, contract.UpdateDrainRoute, daemonDrainOperation, nil, &machine); err != nil {
		return nil, err
	}
	return &machine, nil
}

func (channel *daemonChannel) machine(ctx context.Context) (*apiclient.MachineFull, error) {
	var machine apiclient.MachineFull
	if err := channel.call(ctx, http.MethodGet, contract.UpdateMachineRoute, daemonInspectOperation, nil, &machine); err != nil {
		return nil, err
	}
	return &machine, nil
}

func (channel *daemonChannel) publish(ctx context.Context, status apiclient.MachineUpdateStatusDto) error {
	return channel.call(ctx, http.MethodPost, contract.UpdateStatusRoute, publishStatusOperation, status, nil)
}

func (channel *daemonChannel) call(ctx context.Context, method, route, operation string, input, output any) (resultErr error) {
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
