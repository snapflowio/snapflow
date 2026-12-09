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
	"errors"
	"fmt"
	"maps"
	"os"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/diskusage"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

type Records struct {
	paths datadir.Layout
}

func NewRecords(paths datadir.Layout) Records {
	return Records{paths: paths}
}

func (r Records) GPUHolders() (gpu.Holders, error) {
	listing, err := instancestore.List(r.paths)
	if err != nil {
		return gpu.Holders{}, err
	}
	holders := gpu.Holders{Readable: make([]gpu.Holder, 0, len(listing.Instances)), Unreadable: listing.Unreadable}
	for _, metadata := range listing.Instances {
		holders.Readable = append(holders.Readable, gpu.Holder{
			InstanceID:  metadata.ID,
			State:       metadata.State,
			PCIDevices:  metadata.PCIDevices,
			Assignments: gpuAssignments(metadata.GPUAssignments),
		})
	}
	return holders, nil
}

func (r Records) InstanceAllocation(id string) (admission.Resources, error) {
	metadata, err := instancestore.Read(r.paths, id)
	if err != nil {
		return admission.Resources{}, err
	}
	return admissionInstance(metadata).Allocation(), nil
}

func (r Records) SampleDisk() (admission.DiskSample, error) {
	listing, err := instancestore.List(r.paths)
	if err != nil {
		return admission.DiskSample{}, fmt.Errorf("list instances for machine disk usage: %w", err)
	}
	breakdown, err := r.supportBreakdown(listing.Instances)
	if err != nil {
		return admission.DiskSample{}, err
	}
	workloadDisks, err := r.workloadDisks(listing.Instances)
	if err != nil {
		return admission.DiskSample{}, fmt.Errorf("list workload disks for machine disk usage: %w", err)
	}
	claimed := breakdown.FixedSupportBytes() + breakdown.ReclaimableBytes() + diskusage.FilesAllocatedBytes(workloadDisks)
	return admission.DiskSample{Support: supportAllocations(breakdown), ClaimedBytes: uint64(max(0, claimed))}, nil
}

func (r Records) supportDiskAllocations(instances []instancestore.Record) ([]admission.Allocation, error) {
	breakdown, err := r.supportBreakdown(instances)
	if err != nil {
		return nil, err
	}
	return supportAllocations(breakdown), nil
}

func (r Records) supportBreakdown(instances []instancestore.Record) (diskusage.Breakdown, error) {
	breakdown, err := diskusage.Collect(r.paths, supportInstances(instances))
	if err != nil {
		return diskusage.Breakdown{}, fmt.Errorf("measure machine support disk usage: %w", err)
	}
	return breakdown, nil
}

func supportAllocations(breakdown diskusage.Breakdown) []admission.Allocation {
	return []admission.Allocation{
		{ID: admission.SupportDiskID, Resources: admission.Resources{DiskGiB: admission.DiskGiB(breakdown.FixedSupportBytes())}},
		{ID: admission.TemplateCacheID, Resources: admission.Resources{DiskGiB: admission.DiskGiB(breakdown.ReclaimableBytes())}},
	}
}

func (r Records) workloadDisks(instances []instancestore.Record) ([]string, error) {
	disks := make(map[string]struct{})
	for _, metadata := range instances {
		if metadata.State != microvm.StateDestroyed && !admissionInstance(metadata).SupportDisk {
			addWritableDisks(disks, metadata)
		}
	}
	entries, err := os.ReadDir(r.paths.VolumesDir())
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, err
	}
	for _, entry := range entries {
		if entry.IsDir() {
			disks[r.paths.VolumeData(entry.Name())] = struct{}{}
		}
	}
	return slices.Collect(maps.Keys(disks)), nil
}

func addWritableDisks(disks map[string]struct{}, metadata instancestore.Record) {
	if metadata.OverlayDisk != "" {
		disks[metadata.OverlayDisk] = struct{}{}
	}
	for _, disk := range metadata.AdditionalDisks {
		if !disk.Readonly {
			disks[disk.Path] = struct{}{}
		}
	}
}

func supportInstances(instances []instancestore.Record) diskusage.SupportInstances {
	support := diskusage.SupportInstances{}
	for _, metadata := range instances {
		if metadata.State == microvm.StateDestroyed {
			continue
		}
		switch {
		case metadata.TemplateSeed:
			support.TemplateSeeds = append(support.TemplateSeeds, metadata.ID)
		case vmKind(metadata) == vm.KindBuilder:
			support.Builders = append(support.Builders, metadata.ID)
		}
	}
	return support
}

func admissionInstance(metadata instancestore.Record) admission.Instance {
	return admission.Instance{
		State:          metadata.State,
		CPUVCPUs:       metadata.CPUQuota,
		MemoryGiB:      metadata.MemoryQuota,
		DiskGiB:        metadata.StorageQuota + metadata.AdditionalDiskQuota,
		GPUCount:       metadata.GPUQuota,
		SupportDisk:    metadata.TemplateSeed || vmKind(metadata) == vm.KindBuilder,
		HasNetwork:     instanceHasNetwork(metadata),
		NetworkEnabled: instanceNetworkEnabled(metadata),
	}
}

func (m *Manager) readInstance(instanceID string) (instancestore.Record, error) {
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return instancestore.Record{}, microvm.Errorf(
				microvm.CodeNotFound,
				operationReadInstance,
				"instance %s not found",
				instanceID,
			)
		}
		return instancestore.Record{}, err
	}
	return metadata, nil
}

func (m *Manager) instanceImageRecord(source instancestore.Record) (images.Record, error) {
	reference := source.ResolvedImage
	if reference == "" {
		reference = source.Image
	}
	record, err := m.images.ReadReference(reference)
	if err != nil {
		return images.Record{}, fmt.Errorf("read instance image metadata: %w", err)
	}
	return record, nil
}

func (m *Manager) writeInstance(metadata instancestore.Record) error {
	if err := instancestore.Write(m.paths, metadata); err != nil {
		return err
	}
	m.admission.Set(metadata.ID, admissionInstance(metadata).Allocation())
	return nil
}

func (m *Manager) releaseGPUDevices(ctx context.Context, metadata *instancestore.Record) error {
	if metadata == nil || len(metadata.GPUAssignments) == 0 {
		return nil
	}
	if err := m.gpuAllocator.Release(ctx, metadata.ID, gpuAssignments(metadata.GPUAssignments)); err != nil {
		return err
	}
	metadata.GPUAssignments = nil
	metadata.PCIDevices = nil
	return nil
}
