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
	"cmp"
	"fmt"

	"github.com/snapflowio/microvm-go"
)

const operationAdmit = "admit"

type Resource string

const (
	ResourceCPU     Resource = "cpu"
	ResourceMemory  Resource = "memory"
	ResourceDisk    Resource = "disk"
	ResourceGPU     Resource = "gpu"
	ResourceNetwork Resource = "network"
)

type Resources struct {
	CPUVCPUs         int64
	SharedMilliVCPUs int64
	ShareGroup       string
	MemoryMiB        int64
	DiskGiB          int64
	GPUCount         int64
	NetworkSlots     int64
}

func (r Resources) Validate() error {
	if r.CPUVCPUs < 0 || r.SharedMilliVCPUs < 0 || r.MemoryMiB < 0 || r.DiskGiB < 0 || r.GPUCount < 0 || r.NetworkSlots < 0 {
		return fmt.Errorf("resource values cannot be negative: %+v", r)
	}
	return nil
}

func (r Resources) add(other Resources) Resources {
	return Resources{
		CPUVCPUs:         r.CPUVCPUs + other.CPUVCPUs,
		SharedMilliVCPUs: r.SharedMilliVCPUs + other.SharedMilliVCPUs,
		ShareGroup:       cmp.Or(r.ShareGroup, other.ShareGroup),
		MemoryMiB:        r.MemoryMiB + other.MemoryMiB,
		DiskGiB:          r.DiskGiB + other.DiskGiB,
		GPUCount:         r.GPUCount + other.GPUCount,
		NetworkSlots:     r.NetworkSlots + other.NetworkSlots,
	}
}

func (r Resources) subtract(other Resources) Resources {
	return Resources{
		CPUVCPUs:         r.CPUVCPUs - other.CPUVCPUs,
		SharedMilliVCPUs: r.SharedMilliVCPUs - other.SharedMilliVCPUs,
		ShareGroup:       cmp.Or(r.ShareGroup, other.ShareGroup),
		MemoryMiB:        r.MemoryMiB - other.MemoryMiB,
		DiskGiB:          r.DiskGiB - other.DiskGiB,
		GPUCount:         r.GPUCount - other.GPUCount,
		NetworkSlots:     r.NetworkSlots - other.NetworkSlots,
	}
}

type Allocation struct {
	ID        string
	Resources Resources
}

func (r Resource) unit() string {
	switch r {
	case ResourceCPU:
		return "vCPU"
	case ResourceMemory:
		return "MiB"
	case ResourceDisk:
		return "GiB"
	case ResourceGPU:
		return "GPU"
	case ResourceNetwork:
		return "slot"
	default:
		return ""
	}
}

func IsInsufficient(err error) bool {
	return microvm.HasCode(
		err,
		microvm.CodeInsufficientCPU,
		microvm.CodeInsufficientMemory,
		microvm.CodeInsufficientDisk,
		microvm.CodeInsufficientGPU,
		microvm.CodeInsufficientNetwork,
	)
}

func Annotate(operation string, err error) error {
	if IsInsufficient(err) {
		return err
	}
	return fmt.Errorf("%s: %w", operation, err)
}

func (r Resources) exceeds(other Resources) bool {
	return r.CPUVCPUs > other.CPUVCPUs ||
		r.SharedMilliVCPUs > other.SharedMilliVCPUs ||
		r.MemoryMiB > other.MemoryMiB ||
		r.DiskGiB > other.DiskGiB ||
		r.GPUCount > other.GPUCount ||
		r.NetworkSlots > other.NetworkSlots
}

func (r Resources) covering(other Resources) Resources {
	return Resources{
		CPUVCPUs:         max(r.CPUVCPUs, other.CPUVCPUs),
		SharedMilliVCPUs: max(r.SharedMilliVCPUs, other.SharedMilliVCPUs),
		ShareGroup:       cmp.Or(r.ShareGroup, other.ShareGroup),
		MemoryMiB:        max(r.MemoryMiB, other.MemoryMiB),
		DiskGiB:          max(r.DiskGiB, other.DiskGiB),
		GPUCount:         max(r.GPUCount, other.GPUCount),
		NetworkSlots:     max(r.NetworkSlots, other.NetworkSlots),
	}
}

func validateAgainstCapacity(capacity, used, held, requested Resources) error {
	checks := []struct {
		resource  Resource
		code      microvm.Code
		capacity  int64
		allocated int64
		held      int64
		requested int64
	}{
		{ResourceCPU, microvm.CodeInsufficientCPU, capacity.CPUVCPUs, used.CPUVCPUs, held.CPUVCPUs, requested.CPUVCPUs},
		{ResourceMemory, microvm.CodeInsufficientMemory, capacity.MemoryMiB, used.MemoryMiB, held.MemoryMiB, requested.MemoryMiB},
		{ResourceDisk, microvm.CodeInsufficientDisk, capacity.DiskGiB, used.DiskGiB, held.DiskGiB, requested.DiskGiB},
		{ResourceGPU, microvm.CodeInsufficientGPU, capacity.GPUCount, used.GPUCount, held.GPUCount, requested.GPUCount},
		{ResourceNetwork, microvm.CodeInsufficientNetwork, capacity.NetworkSlots, used.NetworkSlots, held.NetworkSlots, requested.NetworkSlots},
	}
	for _, check := range checks {
		if check.requested <= check.held {
			continue
		}
		available := check.capacity - check.allocated
		if check.requested > available {
			unit := check.resource.unit()
			return microvm.Errorf(
				check.code,
				operationAdmit,
				"insufficient %s capacity: requested %d %s, available %d %s (allocated %d of %d %s)",
				check.resource, check.requested, unit, max(0, available), unit, check.allocated, check.capacity, unit,
			)
		}
	}
	return nil
}
