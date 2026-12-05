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

package cloudhypervisor

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"os"

	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/hypervisor/cloudhypervisor/vmmapi"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/socketdial"
)

const (
	vmmAPIServer        = "http://localhost/api/v1"
	maxVMMResponseBytes = 1 << 20
)

type client struct {
	api *vmmapi.ClientWithResponses
}

type faultDecodingDoer struct {
	http *http.Client
}

func (doer faultDecodingDoer) Do(request *http.Request) (*http.Response, error) {
	response, err := doer.http.Do(request)
	if err != nil {
		return nil, err
	}
	response.Body = http.MaxBytesReader(nil, response.Body, maxVMMResponseBytes)
	if response.StatusCode < http.StatusMultipleChoices {
		return response, nil
	}
	defer response.Body.Close()
	body, err := io.ReadAll(response.Body)
	if err != nil {
		return nil, fmt.Errorf("read %s fault response: %w", vmmName, err)
	}
	return nil, decodeFault(response.StatusCode, body)
}

func newClient(socketPath string) (*client, error) {
	api, err := vmmapi.NewClientWithResponses(vmmAPIServer, vmmapi.WithHTTPClient(faultDecodingDoer{
		http: &http.Client{Transport: socketdial.HTTPTransport(socketdial.Unix(socketPath))},
	}))
	if err != nil {
		return nil, fmt.Errorf("create %s API client: %w", vmmName, err)
	}
	return &client{api: api}, nil
}

func withClient(socketPath string, call func(*client) error) error {
	vmm, err := newClient(socketPath)
	if err != nil {
		return err
	}
	return call(vmm)
}

func callFailed(operation string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%s %s: %w", vmmName, operation, err)
}

func (c *client) CreateAndBoot(ctx context.Context, cfg hypervisor.VM) error {
	if _, err := c.api.CreateVMWithResponse(ctx, toVMConfig(cfg)); err != nil {
		return callFailed("create the VM", err)
	}
	_, err := c.api.BootVMWithResponse(ctx)
	return callFailed("boot the VM", err)
}

func (c *client) Pause(ctx context.Context) error {
	_, err := c.api.PauseVMWithResponse(ctx)
	return callFailed("pause the VM", err)
}

func (c *client) Resume(ctx context.Context) error {
	_, err := c.api.ResumeVMWithResponse(ctx)
	return callFailed("resume the VM", err)
}

func (c *client) Snapshot(ctx context.Context, request hypervisor.SnapshotRequest) error {
	if err := os.MkdirAll(request.Destination, filemode.SharedDirectory); err != nil {
		return fmt.Errorf("create cloud-hypervisor snapshot directory: %w", err)
	}
	_, err := c.api.PutVmSnapshotWithResponse(ctx, vmmapi.VmSnapshotConfig{DestinationUrl: fileURLScheme + request.Destination})
	return callFailed("snapshot the VM", err)
}

func (c *client) Restore(ctx context.Context, request vmmapi.RestoreConfig) error {
	_, err := c.api.PutVmRestoreWithResponse(ctx, request)
	return callFailed("restore the VM", err)
}

func (c *client) ShutdownVMM(ctx context.Context) error {
	_, err := c.api.ShutdownVMMWithResponse(ctx)
	return callFailed("shut down the VMM", err)
}

func (c *client) Info(ctx context.Context) (hypervisor.VMInfo, error) {
	response, err := c.api.GetVmInfoWithResponse(ctx)
	if err != nil {
		return hypervisor.VMInfo{}, callFailed("read the VM information", err)
	}
	if response.JSON200 == nil {
		return hypervisor.VMInfo{}, fmt.Errorf("decode cloud-hypervisor info: status %d has no VM information", response.StatusCode())
	}
	vmState, err := vmState(response.JSON200.State)
	if err != nil {
		return hypervisor.VMInfo{}, fmt.Errorf("decode cloud-hypervisor VM state: %w", err)
	}
	return hypervisor.VMInfo{State: vmState}, nil
}

func vmState(state vmmapi.VmState) (hypervisor.VMState, error) {
	switch state {
	case vmmapi.VmStateRunning:
		return hypervisor.VMStateRunning, nil
	case vmmapi.VmStatePaused:
		return hypervisor.VMStatePaused, nil
	default:
		return "", fmt.Errorf("unsupported VM state %q", state)
	}
}
