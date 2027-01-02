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

package vm

import (
	"context"
	"fmt"
	"os"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

func (l *Launcher) Start(ctx context.Context, spec vmspec.Spec, assets Assets) (vmm.Process, error) {
	config, err := l.HypervisorConfig(ctx, spec, assets)
	if err != nil {
		return vmm.Process{}, err
	}
	if err := validateSocketPaths(config); err != nil {
		return vmm.Process{}, err
	}
	return l.backend.Start(ctx, config)
}

func validateSocketPaths(config vmm.Config) error {
	for _, socket := range []struct {
		label string
		path  string
	}{
		{label: "API", path: config.SocketPath},
		{label: "vsock", path: config.VsockSocket},
	} {
		if strings.TrimSpace(socket.path) == "" {
			continue
		}
		if err := vmsocket.ValidateUnixPath(socket.path); err != nil {
			return fmt.Errorf("validate microVM %s socket: %w", socket.label, err)
		}
	}
	return nil
}

func (l *Launcher) HypervisorConfig(ctx context.Context, spec vmspec.Spec, assets Assets) (vmm.Config, error) {
	hypervisorBinary, err := l.Binary(ctx)
	if err != nil {
		return vmm.Config{}, err
	}
	jailPaths, err := l.jailPaths(spec.ID)
	if err != nil {
		return vmm.Config{}, err
	}
	disks, err := spec.Disks()
	if err != nil {
		return vmm.Config{}, err
	}
	kernelPath, initrdPath, err := l.bootImagePaths(assets)
	if err != nil {
		return vmm.Config{}, err
	}
	bootPolicy := l.instanceBootPolicy(spec)
	return vmm.Config{
		ID:               spec.ID,
		GenerationID:     spec.GenerationID,
		Binary:           hypervisorBinary,
		VCPUs:            int(max(1, spec.CPUQuota)),
		OfferedVCPUs:     l.offeredVCPUs,
		CPUShare:         spec.Request.CPUShare,
		MemoryBytes:      spec.MemoryBytes(),
		Disks:            disks,
		Networks:         spec.Networks(),
		SerialLogPath:    l.paths.InstanceAppLog(spec.ID),
		VsockCID:         spec.VsockCID,
		VsockSocket:      spec.VsockSocket,
		PCIDevices:       slices.Clone(spec.PCIDevices),
		KernelPath:       kernelPath,
		InitrdPath:       initrdPath,
		KernelArgs:       kernelArgs(bootPolicy),
		GuestMemory:      bootPolicy.Memory.GuestMemory(l.transparentHugePages),
		SocketPath:       spec.SocketPath,
		VMMLogPath:       l.paths.InstanceVMMLog(spec.ID),
		EventLogPath:     l.paths.InstanceVMMEvents(spec.ID),
		NetworkNamespace: l.networkNamespace(spec),
		SharedAccessLock: l.paths.SystemSharedAccessLock(),
		Jail:             jailPaths,
		Background:       spec.TemplateSeed,
		Expendable:       spec.TemplateSeed || spec.Housekeeping,
		Logger:           l.logger,
	}, nil
}

func (l *Launcher) jailPaths(instanceID string) (vmm.JailPaths, error) {
	writable := []string{l.paths.InstanceVMMDir(instanceID), l.paths.InstanceSnapshotsDir(instanceID)}
	for _, directory := range writable {
		if err := os.MkdirAll(directory, DirectoryMode); err != nil {
			return vmm.JailPaths{}, fmt.Errorf("create VMM directory %s: %w", directory, err)
		}
	}
	identity, err := l.identities.Assign(instanceID)
	if err != nil {
		return vmm.JailPaths{}, fmt.Errorf("resolve VMM identity: %w", err)
	}
	return vmm.JailPaths{
		UID: identity.UID, GID: identity.GID,
		Root: l.paths.InstanceJailRoot(instanceID), Writable: writable,
	}, nil
}
