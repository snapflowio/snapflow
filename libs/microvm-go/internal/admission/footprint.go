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

package admission

import (
	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go"
)

const (
	vmMemoryBaseOverheadBytes  = 256 * units.MiB
	VMMemoryOverheadMiB        = vmMemoryBaseOverheadBytes / units.MiB
	guestBytesPerPageTableByte = 512
	networkSlot                = 1
)

func VMMemoryOverhead(guestBytes int64) int64 {
	return vmMemoryBaseOverheadBytes + max(guestBytes, 0)/guestBytesPerPageTableByte
}

type Instance struct {
	State          microvm.State
	CPUVCPUs       int64
	CPUShare       *microvm.CPUShare
	MemoryGiB      int64
	DiskGiB        int64
	GPUCount       int64
	SupportDisk    bool
	HasNetwork     bool
	NetworkEnabled bool
}

func Footprint(cpu, memoryGiB, diskGiB, gpus int64) Resources {
	return Resources{
		CPUVCPUs:  cpu,
		MemoryMiB: MemoryFootprintMiB(memoryGiB),
		DiskGiB:   diskGiB,
		GPUCount:  gpus,
	}
}

func (r Resources) WithCPUShare(share *microvm.CPUShare) Resources {
	if share != nil {
		r.CPUVCPUs = 0
		r.SharedMilliVCPUs = share.GuaranteedMilliVCPUs
		r.ShareGroup = share.Group
	}
	return r
}

func (r Resources) withoutCPU() Resources {
	r.CPUVCPUs, r.SharedMilliVCPUs, r.ShareGroup = 0, 0, ""
	return r
}

func RequestFootprint(request microvm.CreateRequest) Resources {
	return Footprint(request.CPUQuota, request.MemoryQuota, request.StorageQuota, request.GPUQuota).WithCPUShare(request.CPUShare)
}

func RequestVolumes(request microvm.CreateRequest) []Allocation {
	allocations := make([]Allocation, 0, len(request.Volumes))
	for _, volume := range request.Volumes {
		allocations = append(allocations, Allocation{ID: VolumeID(volume.ID), Resources: Resources{DiskGiB: volume.SizeGiB}})
	}
	return allocations
}

func (r Resources) With(allocations []Allocation) Resources {
	for _, allocation := range allocations {
		r = r.add(allocation.Resources)
	}
	return r
}

func DiskGiB(bytes int64) int64 {
	if bytes <= 0 {
		return 0
	}
	return (bytes + units.GiB - 1) / units.GiB
}

func MemoryFootprintMiB(guestGiB int64) int64 {
	if guestGiB <= 0 {
		return 0
	}
	guestBytes := guestGiB * units.GiB
	return (guestBytes + VMMemoryOverhead(guestBytes)) / units.MiB
}

func (r Resources) WithNetwork(enabled bool) Resources {
	if enabled {
		r.NetworkSlots = networkSlot
	}
	return r
}

func (i Instance) Active() Resources {
	return Footprint(i.CPUVCPUs, i.MemoryGiB, i.DiskGiB, i.GPUCount).WithCPUShare(i.CPUShare).WithNetwork(i.NetworkEnabled)
}

func (i Instance) Stored() Resources {
	return Resources{DiskGiB: i.DiskGiB, NetworkSlots: i.NetworkSlots()}
}

func (i Instance) NetworkSlots() int64 {
	if i.HasNetwork {
		return networkSlot
	}
	return 0
}

func (i Instance) Allocation() Resources {
	if i.State == microvm.StateDestroyed {
		return Resources{}
	}
	resources := Resources{NetworkSlots: i.NetworkSlots()}
	if !i.SupportDisk {
		resources.DiskGiB = i.DiskGiB
	}
	if consumesCompute(i.State) || i.State == microvm.StateDestroying {
		resources.CPUVCPUs = i.CPUVCPUs
		resources = resources.WithCPUShare(i.CPUShare)
		resources.MemoryMiB = MemoryFootprintMiB(i.MemoryGiB)
		resources.GPUCount = i.GPUCount
	}
	return resources
}

func (i Instance) Stopped() Resources {
	resources := i.Allocation().withoutCPU()
	resources.MemoryMiB = 0
	return resources
}

func (i Instance) Observed(running bool) Resources {
	resources := i.Allocation()
	if running {
		return resources
	}
	resources = resources.withoutCPU()
	resources.MemoryMiB = 0
	resources.GPUCount = 0
	return resources
}

func consumesCompute(state microvm.State) bool {
	switch state {
	case microvm.StateCreating,
		microvm.StateRestoring,
		microvm.StateStarted,
		microvm.StatePaused,
		microvm.StateStarting,
		microvm.StateStopping,
		microvm.StateResizing:
		return true
	default:
		return false
	}
}
