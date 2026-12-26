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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vm_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import "strconv"

const (
	schemaMajor           = 2
	schemaMinor           = 6
	systemOwner           = "snapflow"
	consolePort           = "0"
	bytesPerMiB           = 1 << 20
	attachmentVirtualDisk = "VirtualDisk"
	maximumDisks          = 64
	diskController        = "0"
)

type schemaVersion struct {
	Major int
	Minor int
}

type computeSystem struct {
	Owner                             string
	SchemaVersion                     schemaVersion
	ShouldTerminateOnLastHandleClosed bool
	VirtualMachine                    virtualMachine
}

type virtualMachine struct {
	StopOnReset     bool
	Chipset         chipset
	ComputeTopology computeTopology
	Devices         devices
	StorageQoS      *storageQoS `json:",omitempty"`
}

type storageQoS struct {
	IopsMaximum      uint64
	BandwidthMaximum uint64
}

type chipset struct {
	LinuxKernelDirect linuxKernelDirect
}

type linuxKernelDirect struct {
	KernelFilePath string
	InitRdPath     string
	KernelCmdLine  string
}

type computeTopology struct {
	Memory    memoryTopology
	Processor processorTopology
}

type memoryTopology struct {
	SizeInMB        int64
	AllowOvercommit bool
}

type processorTopology struct {
	Count  int
	Limit  int64 `json:",omitempty"`
	Weight int64 `json:",omitempty"`
}

type devices struct {
	ComPorts map[string]comPort
	Scsi     map[string]scsiController `json:",omitempty"`
	HvSocket hvSocket
}

type comPort struct {
	NamedPipe string
}

type scsiController struct {
	Attachments map[string]scsiAttachment
}

type scsiAttachment struct {
	Type                   string
	Path                   string
	ReadOnly               bool
	AlwaysAllowSparseFiles bool
}

type hvSocket struct {
	HvSocketConfig hvSocketConfig
}

type hvSocketConfig struct {
	DefaultBindSecurityDescriptor    string
	DefaultConnectSecurityDescriptor string
}

func newDocument(config Config, consolePipe, socketAccess string) computeSystem {
	return computeSystem{
		Owner:                             systemOwner,
		SchemaVersion:                     schemaVersion{Major: schemaMajor, Minor: schemaMinor},
		ShouldTerminateOnLastHandleClosed: true,
		VirtualMachine: virtualMachine{
			StopOnReset: true,
			Chipset: chipset{LinuxKernelDirect: linuxKernelDirect{
				KernelFilePath: config.KernelPath,
				InitRdPath:     config.InitrdPath,
				KernelCmdLine:  config.KernelArgs,
			}},
			ComputeTopology: computeTopology{
				Memory: memoryTopology{SizeInMB: config.MemoryBytes / bytesPerMiB, AllowOvercommit: true},
				Processor: processorTopology{
					Count:  config.Processors,
					Limit:  config.ProcessorLimit,
					Weight: config.ProcessorWeight,
				},
			},
			Devices: devices{
				ComPorts: map[string]comPort{consolePort: {NamedPipe: consolePipe}},
				Scsi:     scsiControllers(config.Disks),
				HvSocket: hvSocket{HvSocketConfig: hvSocketConfig{
					DefaultBindSecurityDescriptor:    socketAccess,
					DefaultConnectSecurityDescriptor: socketAccess,
				}},
			},
			StorageQoS: storageLimits(config),
		},
	}
}

func storageLimits(config Config) *storageQoS {
	if config.DiskBytesPerSecond == 0 && config.DiskOperationsPerSecond == 0 {
		return nil
	}
	return &storageQoS{IopsMaximum: config.DiskOperationsPerSecond, BandwidthMaximum: config.DiskBytesPerSecond}
}

func scsiControllers(disks []Disk) map[string]scsiController {
	if len(disks) == 0 {
		return nil
	}
	attachments := make(map[string]scsiAttachment, len(disks))
	for index, disk := range disks {
		attachments[strconv.Itoa(index)] = scsiAttachment{
			Type:                   attachmentVirtualDisk,
			Path:                   disk.Path,
			ReadOnly:               disk.ReadOnly,
			AlwaysAllowSparseFiles: true,
		}
	}
	return map[string]scsiController{diskController: {Attachments: attachments}}
}
