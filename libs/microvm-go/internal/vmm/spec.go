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

package vmm

import (
	"log/slog"

	"github.com/snapflowio/microvm-go"
)

const (
	PageCacheHeadroomBytes      = 512 << 20
	BackgroundCPUWeight         = 1
	diskBytesPerSecondPerVCPU   = 128 << 20
	diskOperationsPerSecondVCPU = 4000
)

type VMState string

const (
	VMStateRunning VMState = "running"
	VMStatePaused  VMState = "paused"
)

type VMInfo struct {
	State VMState
}

type GuestMemoryConfig struct {
	EnableBalloon        bool
	FreePageReporting    bool
	DeflateOnOOM         bool
	TransparentHugePages bool
}

type DiskFormat string

const (
	DiskFormatRaw   DiskFormat = "raw"
	DiskFormatEROFS DiskFormat = "erofs"
	DiskFormatEXT4  DiskFormat = "ext4"
)

type Disk struct {
	Path     string
	Serial   string
	Format   DiskFormat
	Readonly bool
	Direct   bool
	Private  bool
}

type NetworkDevice struct {
	TAPDevice  string
	IP         string
	MAC        string
	Netmask    string
	Gateway    string
	GatewayMAC string
}

type Config struct {
	ID               string
	GenerationID     string
	Binary           string
	VCPUs            int
	OfferedVCPUs     int
	CPUShare         *microvm.CPUShare
	MemoryBytes      int64
	Disks            []Disk
	Networks         []NetworkDevice
	SerialLogPath    string
	VsockCID         int64
	VsockSocket      string
	PCIDevices       []string
	KernelPath       string
	InitrdPath       string
	KernelArgs       string
	GuestMemory      GuestMemoryConfig
	SocketPath       string
	VMMLogPath       string
	EventLogPath     string
	NetworkNamespace string
	SharedAccessLock string
	Jail             JailPaths
	Background       bool
	Expendable       bool
	Logger           *slog.Logger
}

func (config Config) DiskBytesPerSecond() uint64 {
	return uint64(config.VCPUs) * diskBytesPerSecondPerVCPU
}

func (config Config) DiskOperationsPerSecond() uint64 {
	return uint64(config.VCPUs) * diskOperationsPerSecondVCPU
}

type JailPaths struct {
	UID      uint32
	GID      uint32
	Root     string
	Writable []string
	ReadOnly []string
}
