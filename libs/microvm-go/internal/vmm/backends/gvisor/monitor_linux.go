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

package gvisor

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	monitorServer      = "http://localhost"
	maxMonitorResponse = 1 << 20
)

type monitor struct {
	client *http.Client
}

var _ vmm.Monitor = monitor{}

func newMonitor(socketPath string) monitor {
	return monitor{client: &http.Client{Transport: vmsocket.HTTPTransport(vmsocket.DialUnix(socketPath))}}
}

func (m monitor) Info(ctx context.Context) (vmm.VMInfo, error) {
	state, err := m.call(ctx, http.MethodGet, infoRoute)
	if err != nil {
		return vmm.VMInfo{}, fmt.Errorf("read the sandbox state: %w", err)
	}
	return vmm.VMInfo{State: vmm.VMState(state)}, nil
}

func (m monitor) Shutdown(ctx context.Context) error {
	if _, err := m.call(ctx, http.MethodPost, shutdownRoute); err != nil {
		return fmt.Errorf("shut down the sandbox: %w", err)
	}
	return nil
}

func (m monitor) Pause(context.Context) error {
	return unsupported(operationPause)
}

func (m monitor) Resume(context.Context) error {
	return unsupported(operationResume)
}

func (m monitor) Snapshot(context.Context, string) error {
	return unsupported(operationSnapshot)
}

func (m monitor) call(ctx context.Context, method, route string) (_ string, returnErr error) {
	outgoing, err := http.NewRequestWithContext(ctx, method, monitorServer+route, http.NoBody)
	if err != nil {
		return "", err
	}
	incoming, err := m.client.Do(outgoing)
	if err != nil {
		return "", err
	}
	defer func() { returnErr = errors.Join(returnErr, incoming.Body.Close()) }()
	body, err := io.ReadAll(io.LimitReader(incoming.Body, maxMonitorResponse))
	if err != nil {
		return "", err
	}
	if incoming.StatusCode >= http.StatusMultipleChoices {
		return "", fmt.Errorf("%s: %s", incoming.Status, body)
	}
	return string(body), nil
}
