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

package instances

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) AllocatedResources(ctx context.Context) (microvm.Allocation, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Allocation{}, err
	}
	pooled := make(map[string]struct{})
	for _, memberID := range m.templatePool.MemberIDs() {
		pooled[memberID] = struct{}{}
	}
	allocated := reportedResources(m.admission.CommittedExcept(func(id string) bool {
		_, member := pooled[id]
		return member
	}))
	allocated.DiskGiB -= m.admission.Allocation(admission.TemplateCacheID).DiskGiB
	return allocated, nil
}

func (m *Manager) SupportResources(ctx context.Context) (microvm.Allocation, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Allocation{}, err
	}
	listing, err := instancestore.List(m.paths)
	if err != nil {
		return microvm.Allocation{}, err
	}
	workloads := make(map[string]struct{}, len(listing.Instances)+1)
	workloads[admission.TemplateCacheID] = struct{}{}
	for _, metadata := range listing.Instances {
		if !vmKind(metadata).Internal() {
			workloads[metadata.ID] = struct{}{}
		}
	}
	return reportedResources(m.admission.CommittedExcept(func(id string) bool {
		_, workload := workloads[id]
		return workload
	})), nil
}

func (m *Manager) Capacity(ctx context.Context) (microvm.Capacity, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Capacity{}, err
	}
	return microvm.Capacity{
		Allocation:          reportedResources(m.admission.Capacity()),
		VMMemoryOverheadMiB: admission.VMMemoryOverheadMiB,
		CPUGranularity:      m.admission.CPUGranularity(),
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

func (m *Manager) admissionAllocations(ctx context.Context) ([]admission.Allocation, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	listing, err := instancestore.List(m.paths)
	if err != nil {
		return nil, err
	}
	allocations := make([]admission.Allocation, 0, len(listing.Instances)+1)
	for _, metadata := range listing.Instances {
		if metadata.State == microvm.StateDestroyed {
			continue
		}
		running := m.launcher.VM(vmSpec(metadata)).Running(ctx)
		allocations = append(allocations, admission.Allocation{ID: metadata.ID, Resources: admissionInstance(metadata).Observed(running)})
	}
	volumes, err := m.volumes.List(ctx)
	if err != nil {
		return nil, err
	}
	for _, volume := range volumes {
		allocations = append(allocations, admission.Allocation{
			ID:        admission.VolumeID(volume.ID),
			Resources: admission.Resources{DiskGiB: volume.SizeGiB},
		})
	}
	support, err := m.records.supportDiskAllocations(listing.Instances)
	if err != nil {
		return nil, err
	}
	return append(allocations, support...), nil
}

func (m *Manager) ImageCount(context.Context) (int, error) {
	return m.images.Count()
}
