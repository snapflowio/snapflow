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

package gvisor

import (
	"context"
	"encoding/json"
	"fmt"
	"net"
	"os"
	"path"
	"slices"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/jail/topology"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/jailed"
)

const (
	sandboxName        = "snapflow-sandbox"
	hostTasksPerTask   = 3
	sandboxOpenFiles   = 1 << 18
	tunnelDevice       = "/dev/net/tun"
	randomDevice       = "/dev/urandom"
	nullDevice         = "/dev/null"
	disksDirectory     = "/disks"
	runDirectory       = "/run"
	temporaryDirectory = "/tmp"
	cgroupDirectory    = "/sys/fs/cgroup"
)

type sandboxRequest struct {
	ID           string          `json:"id"`
	GenerationID string          `json:"generationId"`
	Runtime      string          `json:"runtime"`
	Root         string          `json:"root"`
	MemoryBytes  int64           `json:"memoryBytes"`
	Disks        []sandboxDisk   `json:"disks"`
	Network      *sandboxNetwork `json:"network,omitempty"`
	GuestSocket  string          `json:"guestSocket"`
	ConsolePath  string          `json:"consolePath"`
}

type sandboxDisk struct {
	Serial   string `json:"serial"`
	Type     string `json:"type"`
	Source   string `json:"source"`
	ReadOnly bool   `json:"readOnly"`
}

type sandboxNetwork struct {
	Device     string           `json:"device"`
	Address    string           `json:"address"`
	PrefixBits int              `json:"prefixBits"`
	Gateway    string           `json:"gateway"`
	GuestMAC   net.HardwareAddr `json:"guestMac"`
	GatewayMAC net.HardwareAddr `json:"gatewayMac"`
}

func launch(ctx context.Context, config vmm.Config, root string) (vmm.Process, error) {
	request, spec, err := describe(config, root)
	if err != nil {
		return vmm.Process{}, err
	}
	encoded, err := json.Marshal(request)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("encode the sandbox request: %w", err)
	}
	spec.Arguments = []string{string(encoded)}
	return jailed.Launch(ctx, jailed.Request{
		Name: sandboxName, Config: config, Jail: spec,
		Tasks: guestconfig.ProvidedTaskLimit * hostTasksPerTask,
		Initialize: func() error {
			_, err := newMonitor(config.SocketPath).Info(ctx)
			return err
		},
	})
}

func describe(config vmm.Config, root string) (sandboxRequest, jail.Spec, error) {
	executable, err := os.Executable()
	if err != nil {
		return sandboxRequest{}, jail.Spec{}, fmt.Errorf("find the sandbox monitor: %w", err)
	}
	if err := jailed.EnsureFiles(config.SerialLogPath); err != nil {
		return sandboxRequest{}, jail.Spec{}, err
	}
	scheduled, err := topology.CoreScheduling()
	if err != nil {
		return sandboxRequest{}, jail.Spec{}, err
	}
	network, err := describeNetwork(config.Networks)
	if err != nil {
		return sandboxRequest{}, jail.Spec{}, err
	}
	spec := jail.Spec{
		ID: config.ID, Root: config.Jail.Root, UID: config.Jail.UID, GID: config.Jail.GID,
		Name: sandboxName, Executable: executable, IDSpan: jail.IdentityRange,
		ReadOnly:         slices.Concat(config.Jail.ReadOnly, []string{config.Binary, sidecars(config.Binary), root}),
		Writable:         slices.Concat(config.Jail.Writable, jailed.NonEmpty(config.SerialLogPath)),
		Devices:          []string{tunnelDevice, randomDevice, nullDevice},
		Directories:      []string{runDirectory, temporaryDirectory, cgroupDirectory},
		NetworkNamespace: config.NetworkNamespace,
		OpenFiles:        sandboxOpenFiles,
		IsolateSiblings:  scheduled,
		Expendable:       config.Expendable,
	}
	request := sandboxRequest{
		ID: config.ID, GenerationID: config.GenerationID, Runtime: config.Binary, Root: root, MemoryBytes: config.MemoryBytes,
		Network: network, GuestSocket: config.VsockSocket, ConsolePath: config.SerialLogPath,
	}
	for _, disk := range config.Disks {
		described, err := describeDisk(disk, &spec)
		if err != nil {
			return sandboxRequest{}, jail.Spec{}, err
		}
		request.Disks = append(request.Disks, described)
	}
	spec.ReadOnly = jailed.CleanPaths(spec.ReadOnly)
	spec.Writable = jailed.CleanPaths(spec.Writable)
	return request, spec, nil
}

func describeDisk(disk vmm.Disk, spec *jail.Spec) (sandboxDisk, error) {
	described := sandboxDisk{Serial: disk.Serial, Type: bindMount, Source: disk.Path, ReadOnly: disk.Readonly}
	switch disk.Format {
	case vmm.DiskFormatEROFS:
		described.Type = imageMount
		spec.ReadOnly = append(spec.ReadOnly, disk.Path)
	case vmm.DiskFormatEXT4:
		described.Source = path.Join(disksDirectory, disk.Serial)
		spec.Filesystems = append(spec.Filesystems, jail.Filesystem{
			Image: disk.Path, Target: described.Source, ReadOnly: disk.Readonly,
			Discard: disk.Serial == guestconfig.BuilderStateDiskSerial,
		})
	case vmm.DiskFormatRaw:
		if disk.Readonly {
			spec.ReadOnly = append(spec.ReadOnly, disk.Path)
		} else {
			spec.Writable = append(spec.Writable, disk.Path)
		}
	default:
		return sandboxDisk{}, fmt.Errorf("disk %s has the unsupported format %q", disk.Serial, disk.Format)
	}
	return described, nil
}

func describeNetwork(devices []vmm.NetworkDevice) (*sandboxNetwork, error) {
	if len(devices) == 0 {
		return nil, nil
	}
	device := devices[0]
	guestMAC, err := net.ParseMAC(device.MAC)
	if err != nil {
		return nil, fmt.Errorf("parse the guest MAC: %w", err)
	}
	gatewayMAC, err := net.ParseMAC(device.GatewayMAC)
	if err != nil {
		return nil, fmt.Errorf("parse the gateway MAC: %w", err)
	}
	return &sandboxNetwork{
		Device: device.TAPDevice, Address: device.IP, PrefixBits: guestconfig.CIDRFromNetmask(device.Netmask),
		Gateway: device.Gateway, GuestMAC: guestMAC, GatewayMAC: gatewayMAC,
	}, nil
}
