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

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/guestconfig"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

type Spec struct {
	Identity
	ID                  string
	VMMSlot             string
	Kind                Kind
	Artifact            microvm.ArtifactIdentity
	Request             microvm.CreateRequest
	OSUser              string
	CPUQuota            int64
	MemoryQuota         int64
	VMMVersion          string
	RootfsDisk          string
	OverlayDisk         string
	ConfigDisk          string
	AdditionalDisks     []cloudhypervisor.Disk
	Volumes             []Volume
	PlatformBundles     []guestconfig.PlatformBundle
	Hosts               []guestconfig.HostsEntry
	Network             *network.Allocation
	PCIDevices          []string
	SocketPath          string
	VsockSocket         string
	VsockCID            int64
	GuestServices       []guest.Service
	RequiresSecretEnv   bool
	TemplateSeed        bool
	TemplateKey         string
	WorkloadInitialized bool
}

type Volume struct {
	MountPath string
	Subpath   string
	ReadOnly  bool
}

func (s Spec) Slot() string {
	if s.VMMSlot != "" {
		return s.VMMSlot
	}
	return s.ID
}

func (s Spec) MemoryBytes() int64 {
	return max(1, s.MemoryQuota) * units.GiB
}

func (l *Launcher) Start(ctx context.Context, spec Spec, assets Assets) (cloudhypervisor.Process, error) {
	config, err := l.HypervisorConfig(ctx, spec, assets)
	if err != nil {
		return cloudhypervisor.Process{}, err
	}
	if err := validateSocketPaths(config); err != nil {
		return cloudhypervisor.Process{}, err
	}
	return cloudhypervisor.Start(ctx, config)
}

func validateSocketPaths(config cloudhypervisor.Config) error {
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

func (l *Launcher) HypervisorConfig(ctx context.Context, spec Spec, assets Assets) (cloudhypervisor.Config, error) {
	hypervisorBinary, err := l.Binary(ctx)
	if err != nil {
		return cloudhypervisor.Config{}, err
	}
	jailPaths, err := l.jailPaths(spec.ID)
	if err != nil {
		return cloudhypervisor.Config{}, err
	}
	disks, err := spec.disks()
	if err != nil {
		return cloudhypervisor.Config{}, err
	}
	kernelPath, initrdPath, err := l.bootImagePaths(assets)
	if err != nil {
		return cloudhypervisor.Config{}, err
	}
	bootPolicy := l.instanceBootPolicy(spec)
	serialLogPath := ""
	if bootPolicy.SerialConsole {
		serialLogPath = l.paths.InstanceAppLog(spec.ID)
	}
	return cloudhypervisor.Config{
		ID:               spec.Slot(),
		Binary:           hypervisorBinary,
		VCPUs:            int(max(1, spec.CPUQuota)),
		MemoryBytes:      spec.MemoryBytes(),
		Disks:            disks,
		Networks:         spec.networks(),
		SerialLogPath:    serialLogPath,
		VsockCID:         spec.VsockCID,
		VsockSocket:      spec.VsockSocket,
		PCIDevices:       slices.Clone(spec.PCIDevices),
		KernelPath:       kernelPath,
		InitrdPath:       initrdPath,
		KernelArgs:       kernelArgs(spec, bootPolicy),
		GuestMemory:      bootPolicy.Memory.GuestMemory(l.transparentHugePages),
		SocketPath:       spec.SocketPath,
		VMMLogPath:       l.paths.InstanceVMMLog(spec.ID),
		EventLogPath:     l.paths.InstanceVMMEvents(spec.ID),
		NetworkNamespace: spec.namespacePath(),
		Jail:             jailPaths,
		Background:       spec.TemplateSeed,
		Logger:           l.logger,
	}, nil
}

func (l *Launcher) jailPaths(instanceID string) (cloudhypervisor.JailPaths, error) {
	writable := []string{l.paths.InstanceVMMDir(instanceID), l.paths.InstanceSnapshotsDir(instanceID)}
	for _, directory := range writable {
		if err := os.MkdirAll(directory, DirectoryMode); err != nil {
			return cloudhypervisor.JailPaths{}, fmt.Errorf("create VMM directory %s: %w", directory, err)
		}
	}
	identity, err := l.identities.Assign(instanceID)
	if err != nil {
		return cloudhypervisor.JailPaths{}, fmt.Errorf("resolve VMM identity: %w", err)
	}
	return cloudhypervisor.JailPaths{
		UID: identity.UID, GID: identity.GID,
		Root: l.paths.InstanceJailRoot(instanceID), Writable: writable,
	}, nil
}

func (s Spec) namespacePath() string {
	if s.Network == nil {
		return ""
	}
	return network.NamespacePath(s.Network.Namespace)
}

func (s Spec) disks() ([]cloudhypervisor.Disk, error) {
	disks := s.workloadDisks()
	if s.Kind == KindFilesystemMaintainer {
		disks = s.maintenanceDisks()
	}
	for _, disk := range disks {
		if _, err := os.Stat(disk.Path); err != nil {
			return nil, fmt.Errorf("microvm disk %s is not readable: %w", disk.Path, err)
		}
	}
	return disks, nil
}

func (s Spec) workloadDisks() []cloudhypervisor.Disk {
	disks := []cloudhypervisor.Disk{
		{Path: s.RootfsDisk, Readonly: true},
		{Path: s.OverlayDisk, Private: true, Direct: s.Request.DirectIO},
		{Path: s.ConfigDisk, Readonly: true},
	}
	firstVolumeDisk := len(disks)
	disks = append(disks, s.AdditionalDisks...)
	for index := range s.Volumes {
		if firstVolumeDisk+index < len(disks) {
			disks[firstVolumeDisk+index].Persistent = true
		}
	}
	return disks
}

func (s Spec) maintenanceDisks() []cloudhypervisor.Disk {
	return append([]cloudhypervisor.Disk{{Path: s.ConfigDisk, Readonly: true}}, s.AdditionalDisks...)
}

func (s Spec) networks() []cloudhypervisor.NetworkDevice {
	allocation := s.Network
	if allocation == nil {
		return nil
	}
	return []cloudhypervisor.NetworkDevice{{
		TAPDevice: allocation.TAPDevice,
		IP:        allocation.IP,
		MAC:       allocation.MAC,
		Netmask:   allocation.Netmask,
	}}
}
