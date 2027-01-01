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

//go:build linux

package cloudhypervisor

import (
	"context"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/jailed"
)

const (
	apiSocketFlag            = "--api-socket"
	seccompFlag              = "--seccomp"
	seccompEnforce           = "true"
	eventMonitorFlag         = "--event-monitor"
	eventMonitorPath         = "path="
	operationCheckHypervisor = "check hypervisor"
)

type Backend struct {
	binary BinaryInfo
}

var _ vmm.Backend = Backend{}

func NewBackend(binary BinaryInfo) Backend {
	return Backend{binary: binary}
}

func (b Backend) Version() string {
	return b.binary.Version
}

func (b Backend) Binary(ctx context.Context) (string, error) {
	if err := VerifyBinary(ctx, b.binary); err != nil {
		return "", microvm.Errorf(microvm.CodeUnavailable, operationCheckHypervisor, "Cloud Hypervisor is not available: %w", err)
	}
	return b.binary.Path, nil
}

func (b Backend) Monitor(socketPath string) vmm.Monitor {
	return NewClient(socketPath)
}

func (b Backend) Features() microvm.Features {
	return microvm.Features{
		Snapshot:             true,
		Pause:                true,
		Restore:              true,
		Fork:                 true,
		GPU:                  true,
		PreparedTemplate:     true,
		CPUAccounting:        true,
		ScopeCheck:           true,
		WritebackObservation: true,
		MemoryReserve:        true,
		FileAttributes:       true,
		Docker:               true,
		IdentitySpan:         jail.SingleIdentity,
	}
}

func (b Backend) Scope() vmm.ResourceScope {
	return jailed.Scope{}
}

func (b Backend) Start(ctx context.Context, cfg vmm.Config) (vmm.Process, error) {
	return launch(ctx, cfg, launchSpec{Arguments: vmmArguments(cfg), Sysfs: true, Initialize: func() error {
		return NewClient(cfg.SocketPath).createAndBoot(ctx, cfg)
	}})
}

func (b Backend) Restore(ctx context.Context, cfg vmm.Config, snapshotPath string) (vmm.Process, error) {
	request, err := prepareRestore(snapshotPath, cfg.SerialLogPath)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("prepare Cloud Hypervisor restore: %w", err)
	}
	return launch(ctx, cfg, launchSpec{Arguments: vmmArguments(cfg), ReadOnly: []string{snapshotPath}, Sysfs: true, Initialize: func() error {
		return NewClient(cfg.SocketPath).restore(ctx, request)
	}})
}

func vmmArguments(cfg vmm.Config) []string {
	arguments := []string{apiSocketFlag, apiSocketArgument(), seccompFlag, seccompEnforce}
	if cfg.EventLogPath != "" {
		arguments = append(arguments, eventMonitorFlag, eventMonitorPath+cfg.EventLogPath)
	}
	return arguments
}
