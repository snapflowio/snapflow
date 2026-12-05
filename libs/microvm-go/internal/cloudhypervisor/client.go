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

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor/vmmapi"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	vmmAPIServer        = "http://localhost/api/v1"
	maxVMMResponseBytes = 1 << 20
)

type Client struct {
	socketPath string
}

func NewClient(socketPath string) Client {
	return Client{socketPath: socketPath}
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

func (c Client) api() (*vmmapi.ClientWithResponses, error) {
	api, err := vmmapi.NewClientWithResponses(vmmAPIServer, vmmapi.WithHTTPClient(faultDecodingDoer{
		http: &http.Client{Transport: vmsocket.HTTPTransport(vmsocket.DialUnix(c.socketPath))},
	}))
	if err != nil {
		return nil, fmt.Errorf("create %s API client: %w", vmmName, err)
	}
	return api, nil
}

func callFailed(operation string, err error) error {
	if err == nil {
		return nil
	}
	return fmt.Errorf("%s %s: %w", vmmName, operation, err)
}

func (c Client) createAndBoot(ctx context.Context, cfg Config) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	if _, err := api.CreateVMWithResponse(ctx, toVMConfig(cfg)); err != nil {
		return callFailed("create the VM", err)
	}
	_, err = api.BootVMWithResponse(ctx)
	return callFailed("boot the VM", err)
}

func (c Client) restore(ctx context.Context, request vmmapi.RestoreConfig) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	_, err = api.PutVmRestoreWithResponse(ctx, request)
	return callFailed("restore the VM", err)
}

func (c Client) Pause(ctx context.Context) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	_, err = api.PauseVMWithResponse(ctx)
	return callFailed("pause the VM", err)
}

func (c Client) Resume(ctx context.Context) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	_, err = api.ResumeVMWithResponse(ctx)
	return callFailed("resume the VM", err)
}

func (c Client) Snapshot(ctx context.Context, destination string) error {
	if err := os.MkdirAll(destination, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create cloud-hypervisor snapshot directory: %w", err)
	}
	api, err := c.api()
	if err != nil {
		return err
	}
	_, err = api.PutVmSnapshotWithResponse(ctx, vmmapi.VmSnapshotConfig{DestinationUrl: fileURLScheme + destination})
	return callFailed("snapshot the VM", err)
}

func (c Client) Shutdown(ctx context.Context) error {
	api, err := c.api()
	if err != nil {
		return err
	}
	_, err = api.ShutdownVMMWithResponse(ctx)
	return callFailed("shut down the VMM", err)
}

func (c Client) Info(ctx context.Context) (VMInfo, error) {
	api, err := c.api()
	if err != nil {
		return VMInfo{}, err
	}
	response, err := api.GetVmInfoWithResponse(ctx)
	if err != nil {
		return VMInfo{}, callFailed("read the VM information", err)
	}
	if response.JSON200 == nil {
		return VMInfo{}, fmt.Errorf("decode cloud-hypervisor info: status %d has no VM information", response.StatusCode())
	}
	vmState, err := vmState(response.JSON200.State)
	if err != nil {
		return VMInfo{}, fmt.Errorf("decode cloud-hypervisor VM state: %w", err)
	}
	return VMInfo{State: vmState}, nil
}

func vmState(state vmmapi.VmState) (VMState, error) {
	switch state {
	case vmmapi.VmStateRunning:
		return VMStateRunning, nil
	case vmmapi.VmStatePaused:
		return VMStatePaused, nil
	default:
		return "", fmt.Errorf("unsupported VM state %q", state)
	}
}
