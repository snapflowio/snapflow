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

//go:build windows

package hcsvmm

import (
	"context"
	"fmt"
	"os"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
	"golang.org/x/sys/windows"
)

const (
	operationCheckHypervisor = "check hypervisor"
	operationStart           = "start microVM"
	operationRestore         = "restore microVM"
	versionFormat            = "hcs-%d.%d.%d"
)

type Backend struct {
	version   string
	footering *sync.Mutex
}

var _ vmm.Backend = Backend{}

func NewBackend() Backend {
	release := windows.RtlGetVersion()
	return Backend{
		version:   fmt.Sprintf(versionFormat, release.MajorVersion, release.MinorVersion, release.BuildNumber),
		footering: &sync.Mutex{},
	}
}

func (b Backend) Version() string {
	return b.version
}

func (b Backend) Binary(ctx context.Context) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	if err := hcs.CheckHost(); err != nil {
		return "", microvm.Errorf(microvm.CodeUnavailable, operationCheckHypervisor, "the Host Compute Service is not available: %w", err)
	}
	executable, err := os.Executable()
	if err != nil {
		return "", fmt.Errorf("resolve the running executable: %w", err)
	}
	return executable, nil
}

func (b Backend) Monitor(socketPath string) vmm.Monitor {
	return newMonitor(socketPath)
}

func (b Backend) Features() microvm.Features {
	return microvm.Features{
		GPU:            true,
		CPUAccounting:  true,
		ScopeCheck:     true,
		FileAttributes: true,
		Docker:         true,
		IdentitySpan:   jail.SingleIdentity,
	}
}

func (b Backend) Scope() vmm.ResourceScope {
	return resourceScope{}
}

func (b Backend) Start(ctx context.Context, config vmm.Config) (vmm.Process, error) {
	if err := b.prepareDisks(config.Disks); err != nil {
		return vmm.Process{}, err
	}
	return launch(ctx, config)
}

func (b Backend) Restore(context.Context, vmm.Config, string) (vmm.Process, error) {
	return vmm.Process{}, microvm.Errorf(microvm.CodeUnsupported, operationRestore, "restoring a microVM from a snapshot is not supported on Windows")
}

func (b Backend) prepareDisks(disks []vmm.Disk) error {
	b.footering.Lock()
	defer b.footering.Unlock()
	for _, disk := range disks {
		if err := hcs.EnsureVirtualDisk(disk.Path); err != nil {
			return fmt.Errorf("prepare microVM disk %s: %w", disk.Serial, err)
		}
	}
	return nil
}
