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
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/blockdevice"
	"github.com/snapflowio/microvm-go/internal/network/nethost"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
)

const (
	diskDirectoryName        = "disks"
	dedicatedProcessorWeight = 100
	milliPerProcessor        = 1000
)

type request struct {
	ID            string
	KernelPath    string
	InitrdPath    string
	KernelArgs    string
	MemoryBytes   int64
	Processors    int
	Weight        int64
	Disks         []hcs.Disk
	DiskDirectory string

	DiskBytesPerSecond      uint64
	DiskOperationsPerSecond uint64

	AccessLock    string
	ConsolePath   string
	MonitorSocket string
	GuestSocket   string
	Network       *networkLink
	GPUs          []string
}

func processorWeight(config vmm.Config) int64 {
	if config.Background {
		return vmm.BackgroundCPUWeight
	}
	if config.CPUShare == nil {
		return dedicatedProcessorWeight
	}
	capacity := int64(config.VCPUs) * milliPerProcessor
	return max(1, config.CPUShare.GuaranteedMilliVCPUs*dedicatedProcessorWeight/capacity)
}

type networkLink struct {
	Streams string
	Name    string
}

type response struct {
	Error string
}

func newRequest(config vmm.Config) request {
	disks := make([]hcs.Disk, 0, len(config.Disks))
	serials := make([]string, 0, len(config.Disks))
	for _, disk := range config.Disks {
		disks = append(disks, hcs.Disk{Path: disk.Path, ReadOnly: disk.Readonly})
		serials = append(serials, disk.Serial)
	}
	var network *networkLink
	if config.NetworkNamespace != "" {
		network = &networkLink{
			Streams: nethost.Sockets(filepath.Dir(config.NetworkNamespace)).Streams,
			Name:    filepath.Base(config.NetworkNamespace),
		}
	}
	return request{
		ID:            config.ID,
		KernelPath:    config.KernelPath,
		InitrdPath:    config.InitrdPath,
		KernelArgs:    vmm.MergeKernelArgs(config.KernelArgs, blockdevice.KernelArgument+strings.Join(serials, blockdevice.SerialSeparator)),
		MemoryBytes:   config.MemoryBytes,
		Processors:    config.VCPUs,
		Weight:        processorWeight(config),
		Disks:         disks,
		DiskDirectory: filepath.Join(filepath.Dir(config.EventLogPath), diskDirectoryName),
		AccessLock:    config.SharedAccessLock,

		DiskBytesPerSecond:      config.DiskBytesPerSecond(),
		DiskOperationsPerSecond: config.DiskOperationsPerSecond(),

		ConsolePath:   config.SerialLogPath,
		MonitorSocket: config.SocketPath,
		GuestSocket:   config.VsockSocket,
		Network:       network,
		GPUs:          config.PCIDevices,
	}
}
