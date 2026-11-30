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

package firecracker

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/hypervisor"
)

const (
	vmmRequestTimeout      = 90 * time.Second
	serialLogDirectoryMode = 0o755
)

type client struct {
	api *hypervisor.APIClient
}

type apiErrorResponse struct {
	FaultMessage string `json:"fault_message"`
}

type APIError struct {
	StatusCode   int
	FaultMessage string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("status %d: %s", e.StatusCode, e.FaultMessage)
}

func newClient(socketPath string) *client {
	return &client{api: hypervisor.NewAPIClient(vmmName, socketPath, vmmRequestTimeout, decodeFault)}
}

func decodeFault(statusCode int, body []byte) error {
	var apiResponse apiErrorResponse
	if err := json.Unmarshal(body, &apiResponse); err != nil || apiResponse.FaultMessage == "" {
		return nil
	}
	return &APIError{StatusCode: statusCode, FaultMessage: apiResponse.FaultMessage}
}

func (c *client) ConfigureAndStart(ctx context.Context, cfg hypervisor.VM) error {
	if err := c.configureSerial(ctx, cfg.SerialLogPath); err != nil {
		return err
	}
	if err := c.put(ctx, "/boot-source", toBootSource(cfg)); err != nil {
		return fmt.Errorf("configure boot source: %w", err)
	}
	if err := c.put(ctx, "/machine-config", toMachineConfiguration(cfg)); err != nil {
		return fmt.Errorf("configure machine: %w", err)
	}
	if balloonCfg := toBalloonConfig(cfg); balloonCfg != nil {
		if err := c.put(ctx, "/balloon", balloonCfg); err != nil {
			return fmt.Errorf("configure balloon: %w", err)
		}
	}
	if err := c.configureDevices(ctx, cfg); err != nil {
		return err
	}
	if err := c.put(ctx, "/actions", instanceActionInfo{ActionType: "InstanceStart"}); err != nil {
		return fmt.Errorf("start instance: %w", err)
	}
	return nil
}

func (c *client) configureSerial(ctx context.Context, serialLogPath string) error {
	if serialLogPath == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(serialLogPath), serialLogDirectoryMode); err != nil {
		return fmt.Errorf("create serial log directory: %w", err)
	}
	if err := c.put(ctx, "/serial", serialDevice{SerialOutPath: serialLogPath}); err != nil {
		return fmt.Errorf("configure serial: %w", err)
	}
	return nil
}

func (c *client) configureDevices(ctx context.Context, cfg hypervisor.VM) error {
	for _, driveCfg := range toDriveConfigs(cfg) {
		if err := c.put(ctx, "/drives/"+url.PathEscape(driveCfg.DriveID), driveCfg); err != nil {
			return fmt.Errorf("configure drive %s: %w", driveCfg.DriveID, err)
		}
	}
	for _, netCfg := range toNetworkInterfaces(cfg) {
		if err := c.put(ctx, "/network-interfaces/"+url.PathEscape(netCfg.IfaceID), netCfg); err != nil {
			return fmt.Errorf("configure network interface %s: %w", netCfg.IfaceID, err)
		}
	}
	if vsockCfg := toVsockConfig(cfg); vsockCfg != nil {
		if err := c.put(ctx, "/vsock", vsockCfg); err != nil {
			return fmt.Errorf("configure vsock: %w", err)
		}
	}
	return nil
}

func (c *client) put(ctx context.Context, path string, requestBody any) error {
	_, err := c.api.Do(ctx, http.MethodPut, path, requestBody, http.StatusNoContent)
	return err
}

func (c *client) Pause(ctx context.Context) error {
	_, err := c.api.Do(ctx, http.MethodPatch, "/vm", vmState{State: "Paused"}, http.StatusNoContent)
	return err
}

func (c *client) Resume(ctx context.Context) error {
	_, err := c.api.Do(ctx, http.MethodPatch, "/vm", vmState{State: "Resumed"}, http.StatusNoContent)
	return err
}

func (c *client) Info(ctx context.Context) (hypervisor.VMInfo, error) {
	body, err := c.api.Do(ctx, http.MethodGet, "/", nil, http.StatusOK)
	if err != nil {
		return hypervisor.VMInfo{}, err
	}
	var info instanceInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return hypervisor.VMInfo{}, fmt.Errorf("decode firecracker info: %w", err)
	}
	vmState, err := hypervisor.ParseVMState(info.State)
	if err != nil {
		return hypervisor.VMInfo{}, fmt.Errorf("decode firecracker VM state: %w", err)
	}
	return hypervisor.VMInfo{State: vmState}, nil
}

func (c *client) TracksDirtyPages(ctx context.Context) (bool, error) {
	body, err := c.api.Do(ctx, http.MethodGet, "/machine-config", nil, http.StatusOK)
	if err != nil {
		return false, err
	}
	var config machineConfiguration
	if err := json.Unmarshal(body, &config); err != nil {
		return false, fmt.Errorf("decode firecracker machine configuration: %w", err)
	}
	return config.TrackDirtyPages, nil
}

func (c *client) Snapshot(ctx context.Context, request hypervisor.SnapshotRequest) error {
	params, err := toSnapshotCreateParams(request.Destination, request.Kind)
	if err != nil {
		return err
	}
	timeout := c.api.MemoryTransferTimeout(request.MemoryBytes)
	_, err = c.api.DoWithin(ctx, timeout, http.MethodPut, "/snapshot/create", params, http.StatusNoContent)
	return err
}

func (c *client) LoadSnapshot(ctx context.Context, sourcePath string, cfg hypervisor.VM) error {
	timeout := c.api.MemoryTransferTimeout(cfg.MemoryBytes)
	_, err := c.api.DoWithin(ctx, timeout, http.MethodPut, "/snapshot/load", toSnapshotLoadParams(sourcePath, cfg), http.StatusNoContent)
	return err
}
