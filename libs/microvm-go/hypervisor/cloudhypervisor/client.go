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
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"

	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/filemode"
)

const vmmRequestTimeout = 120 * time.Second

type client struct {
	api *hypervisor.APIClient
}

func newClient(socketPath string) *client {
	return &client{api: hypervisor.NewAPIClient(vmmName, socketPath, vmmRequestTimeout, nil)}
}

func (c *client) CreateAndBoot(ctx context.Context, cfg hypervisor.VM) error {
	if _, err := c.api.Do(ctx, http.MethodPut, "/api/v1/vm.create", toVMConfig(cfg), http.StatusNoContent); err != nil {
		return fmt.Errorf("create cloud-hypervisor vm: %w", err)
	}
	if _, err := c.api.Do(ctx, http.MethodPut, "/api/v1/vm.boot", nil, http.StatusNoContent); err != nil {
		return fmt.Errorf("boot cloud-hypervisor vm: %w", err)
	}
	return nil
}

func (c *client) DeleteVM(ctx context.Context) error {
	_, err := c.api.Do(ctx, http.MethodPut, "/api/v1/vm.delete", nil, http.StatusNoContent)
	return err
}

func (c *client) Pause(ctx context.Context) error {
	_, err := c.api.Do(ctx, http.MethodPut, "/api/v1/vm.pause", nil, http.StatusNoContent)
	return err
}

func (c *client) Resume(ctx context.Context) error {
	_, err := c.api.Do(ctx, http.MethodPut, "/api/v1/vm.resume", nil, http.StatusNoContent)
	return err
}

func (c *client) Snapshot(ctx context.Context, request hypervisor.SnapshotRequest) error {
	if err := os.MkdirAll(request.Destination, filemode.SharedDirectory); err != nil {
		return fmt.Errorf("create cloud-hypervisor snapshot directory: %w", err)
	}
	destinationURL := "file://" + request.Destination
	timeout := c.api.MemoryTransferTimeout(request.MemoryBytes)
	_, err := c.api.DoWithin(ctx, timeout, http.MethodPut, "/api/v1/vm.snapshot", vmSnapshotConfig{DestinationURL: &destinationURL}, http.StatusNoContent)
	return err
}

func (c *client) Restore(ctx context.Context, sourcePath string, memoryBytes int64) error {
	sourceURL := "file://" + sourcePath
	timeout := c.api.MemoryTransferTimeout(memoryBytes)
	_, err := c.api.DoWithin(ctx, timeout, http.MethodPut, "/api/v1/vm.restore", restoreConfig{
		SourceURL: sourceURL, MemoryRestoreMode: copyMemoryRestore,
	}, http.StatusNoContent)
	return err
}

func (c *client) ShutdownVMM(ctx context.Context) error {
	_, err := c.api.Do(ctx, http.MethodPut, "/api/v1/vmm.shutdown", nil, http.StatusNoContent)
	return err
}

func (c *client) Info(ctx context.Context) (hypervisor.VMInfo, error) {
	data, err := c.api.Do(ctx, http.MethodGet, "/api/v1/vm.info", nil, http.StatusOK)
	if err != nil {
		return hypervisor.VMInfo{}, err
	}
	var info vmInfo
	if err := json.Unmarshal(data, &info); err != nil {
		return hypervisor.VMInfo{}, fmt.Errorf("decode cloud-hypervisor info: %w", err)
	}
	vmState, err := hypervisor.ParseVMState(info.State)
	if err != nil {
		return hypervisor.VMInfo{}, fmt.Errorf("decode cloud-hypervisor VM state: %w", err)
	}
	return hypervisor.VMInfo{State: vmState}, nil
}
