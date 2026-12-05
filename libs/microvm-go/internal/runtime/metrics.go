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

package runtime

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/state"
)

func (b *Backend) AllocatedResources(ctx context.Context) (microvm.Allocation, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Allocation{}, err
	}
	pooled := make(map[string]struct{})
	for _, memberID := range b.templatePool.memberIDs() {
		pooled[memberID] = struct{}{}
	}
	allocated := reportedResources(b.admission.CommittedExcept(func(id string) bool {
		_, member := pooled[id]
		return member
	}))
	allocated.DiskGiB -= b.admission.Allocation(templateCacheAllocationID).DiskGiB
	return allocated, nil
}

func (b *Backend) SupportResources(ctx context.Context) (microvm.Allocation, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Allocation{}, err
	}
	listing, err := state.ListInstances(b.paths)
	if err != nil {
		return microvm.Allocation{}, err
	}
	workloads := make(map[string]struct{}, len(listing.Instances)+1)
	workloads[templateCacheAllocationID] = struct{}{}
	for _, metadata := range listing.Instances {
		if !isInternalVM(metadata) {
			workloads[metadata.ID] = struct{}{}
		}
	}
	return reportedResources(b.admission.CommittedExcept(func(id string) bool {
		_, workload := workloads[id]
		return workload
	})), nil
}

func (b *Backend) Capacity(ctx context.Context) (microvm.Capacity, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Capacity{}, err
	}
	return microvm.Capacity{
		Allocation:          reportedResources(b.admission.Capacity()),
		VMMemoryOverheadMiB: vmmMemoryOverheadMiB,
		CPUGranularity:      b.admission.CPUGranularity(),
	}, nil
}

func reportedResources(resources admission.Resources) microvm.Allocation {
	return microvm.Allocation{
		CPUVCPUs:  resources.CPUVCPUs,
		MemoryMiB: resources.MemoryMiB,
		DiskGiB:   resources.DiskGiB,
		GPUCount:  resources.GPUCount,
	}
}

func (b *Backend) admissionAllocations(ctx context.Context) ([]admission.Allocation, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	listing, err := state.ListInstances(b.paths)
	if err != nil {
		return nil, err
	}
	allocations := make([]admission.Allocation, 0, len(listing.Instances)+1)
	for _, metadata := range listing.Instances {
		if metadata.State == microvm.StateDestroyed {
			continue
		}
		allocations = append(allocations, admission.Allocation{ID: metadata.ID, Resources: b.observedAllocation(ctx, metadata)})
	}
	volumes, err := b.volumes.List(ctx)
	if err != nil {
		return nil, err
	}
	for _, volume := range volumes {
		allocations = append(allocations, admission.Allocation{
			ID:        volumeAllocationPrefix + volume.ID,
			Resources: admission.Resources{DiskGiB: volume.SizeGiB},
		})
	}
	support, err := b.supportDiskAllocations(listing.Instances)
	if err != nil {
		return nil, err
	}
	return append(allocations, support...), nil
}

func stateConsumesCompute(runtimeState microvm.State) bool {
	switch runtimeState {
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

func (b *Backend) ImageCount(context.Context) (int, error) {
	return b.images.Count()
}

func bytesToGiBCeil(bytes int64) int64 {
	if bytes <= 0 {
		return 0
	}
	return (bytes + bytesPerGiB - 1) / bytesPerGiB
}
