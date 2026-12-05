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

	"github.com/snapflowio/microvm-go/hypervisor"
)

const (
	SnapshotMemoryFile = "memory-ranges"
	SnapshotConfigFile = "config.json"
	SnapshotStateFile  = "state.json"
	APISocketName      = "ch.sock"
	SerialConsole      = "ttyS0"
	apiSocketFlag      = "--api-socket"
	seccompFlag        = "--seccomp"
	seccompEnforce     = "true"
	eventMonitorFlag   = "--event-monitor"
	eventMonitorPath   = "path="
	vmmName            = "cloud-hypervisor"
)

type Backend struct{}

func NewBackend() Backend {
	return Backend{}
}

func (Backend) Start(ctx context.Context, cfg hypervisor.VM) (hypervisor.Process, error) {
	return hypervisor.LaunchVMM(ctx, cfg, hypervisor.LaunchSpec{Name: vmmName, Arguments: vmmArguments(cfg), Sysfs: true, Initialize: func() error {
		return withClient(cfg.SocketPath, func(vmm *client) error { return vmm.CreateAndBoot(ctx, cfg) })
	}})
}

func (Backend) Restore(ctx context.Context, cfg hypervisor.VM, snapshotPath string, options RestoreOptions) (hypervisor.Process, error) {
	request, err := prepareRestore(snapshotPath, options)
	if err != nil {
		return hypervisor.Process{}, fmt.Errorf("prepare Cloud Hypervisor restore: %w", err)
	}
	return hypervisor.LaunchVMM(ctx, cfg, hypervisor.LaunchSpec{Name: vmmName, Arguments: vmmArguments(cfg), ReadOnly: []string{snapshotPath}, Sysfs: true, Initialize: func() error {
		return withClient(cfg.SocketPath, func(vmm *client) error { return vmm.Restore(ctx, request) })
	}})
}

func (Backend) Pause(ctx context.Context, socketPath string) error {
	return withClient(socketPath, func(vmm *client) error { return vmm.Pause(ctx) })
}

func (Backend) Resume(ctx context.Context, socketPath string) error {
	return withClient(socketPath, func(vmm *client) error { return vmm.Resume(ctx) })
}

func (Backend) Info(ctx context.Context, socketPath string) (hypervisor.VMInfo, error) {
	vmm, err := newClient(socketPath)
	if err != nil {
		return hypervisor.VMInfo{}, err
	}
	return vmm.Info(ctx)
}

func (Backend) Snapshot(ctx context.Context, request hypervisor.SnapshotRequest) error {
	return withClient(request.SocketPath, func(vmm *client) error { return vmm.Snapshot(ctx, request) })
}

func (Backend) Shutdown(ctx context.Context, socketPath string) error {
	return withClient(socketPath, func(vmm *client) error { return vmm.ShutdownVMM(ctx) })
}

func vmmArguments(cfg hypervisor.VM) []string {
	arguments := []string{apiSocketFlag, hypervisor.APISocketArgument(), seccompFlag, seccompEnforce}
	if cfg.EventLogPath != "" {
		arguments = append(arguments, eventMonitorFlag, eventMonitorPath+cfg.EventLogPath)
	}
	return arguments
}
