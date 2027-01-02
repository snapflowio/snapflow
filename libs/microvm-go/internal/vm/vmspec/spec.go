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

package vmspec

import (
	"fmt"
	"os"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/blockdevice"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

type Spec struct {
	Identity
	ID                  string
	Kind                Kind
	Artifact            microvm.ArtifactIdentity
	Request             microvm.CreateRequest
	CPUQuota            int64
	MemoryQuota         int64
	VMMVersion          string
	ImageDisks          []string
	OverlayDisk         string
	DockerDisk          string
	ConfigDisk          string
	AdditionalDisks     []vmm.Disk
	Volumes             []Volume
	PlatformBundles     []guestconfig.PlatformBundle
	Network             *addressing.Allocation
	PCIDevices          []string
	GPUConnection       microvm.GPUConnection
	SocketPath          string
	VsockSocket         string
	VsockCID            int64
	GuestServices       []guest.Service
	RequiresSecretEnv   bool
	TemplateSeed        bool
	Housekeeping        bool
	TemplateKey         string
	WorkloadInitialized bool
}

type Volume struct {
	MountPath string
	Subpath   string
	ReadOnly  bool
}

func (s Spec) MemoryBytes() int64 {
	return max(1, s.MemoryQuota) * units.GiB
}

func (s Spec) Disks() ([]vmm.Disk, error) {
	disks := s.workloadDisks()
	if s.Kind == KindFilesystemMaintainer {
		disks = s.maintenanceDisks()
	}
	if len(disks) > guest.MaxPodDisks {
		return nil, fmt.Errorf("microvm has %d disks, the PCI slot budget allows %d", len(disks), guest.MaxPodDisks)
	}
	serials := make(map[string]struct{}, len(disks))
	for _, disk := range disks {
		if err := blockdevice.ValidateSerial(disk.Serial); err != nil {
			return nil, fmt.Errorf("microvm disk %s: %w", disk.Path, err)
		}
		if _, exists := serials[disk.Serial]; exists {
			return nil, fmt.Errorf("microvm disk serial %q is assigned twice", disk.Serial)
		}
		serials[disk.Serial] = struct{}{}
		if _, err := os.Stat(disk.Path); err != nil {
			return nil, fmt.Errorf("microvm disk %s is not readable: %w", disk.Path, err)
		}
	}
	return disks, nil
}

func (s Spec) workloadDisks() []vmm.Disk {
	disks := []vmm.Disk{
		{Path: s.ConfigDisk, Serial: guestconfig.ConfigDiskSerial, Format: vmm.DiskFormatRaw, Readonly: true},
		{Path: s.OverlayDisk, Serial: guestconfig.OverlayDiskSerial, Format: vmm.DiskFormatEXT4, Private: true, Direct: s.Request.DirectIO},
	}
	if s.DockerDisk != "" {
		disks = append(disks, vmm.Disk{Path: s.DockerDisk, Serial: guestconfig.DockerDiskSerial, Format: vmm.DiskFormatEXT4, Private: true, Direct: s.Request.DirectIO})
	}
	for index, path := range s.ImageDisks {
		disks = append(disks, vmm.Disk{Path: path, Serial: guestconfig.ImageDiskSerial(index), Format: vmm.DiskFormatEROFS, Readonly: true})
	}
	return append(disks, s.AdditionalDisks...)
}

func (s Spec) maintenanceDisks() []vmm.Disk {
	return append([]vmm.Disk{{Path: s.ConfigDisk, Serial: guestconfig.ConfigDiskSerial, Format: vmm.DiskFormatRaw, Readonly: true}}, s.AdditionalDisks...)
}

func (s Spec) Networks() []vmm.NetworkDevice {
	allocation := s.Network
	if allocation == nil {
		return nil
	}
	return []vmm.NetworkDevice{{
		TAPDevice:  allocation.TAPDevice,
		IP:         allocation.IP,
		MAC:        allocation.MAC,
		Netmask:    allocation.Netmask,
		Gateway:    allocation.Gateway,
		GatewayMAC: addressing.GatewayMAC,
	}}
}
