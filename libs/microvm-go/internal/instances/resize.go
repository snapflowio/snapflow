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
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) Resize(ctx context.Context, instanceID string, request microvm.ResizeRequest) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.resizeLocked(ctx, instanceID, request)
}

func (m *Manager) resizeLocked(ctx context.Context, instanceID string, request microvm.ResizeRequest) error {
	metadata, err := m.readResizableInstance(instanceID, request)
	if err != nil {
		return err
	}
	target := resizeTarget{
		cpu:     resizedValue(request.CPU, metadata.CPUQuota),
		share:   metadata.RawRequest.CPUShare,
		gpu:     resizedValue(request.GPU, metadata.GPUQuota),
		memory:  resizedValue(request.Memory, metadata.MemoryQuota),
		storage: resizedValue(request.Storage, metadata.StorageQuota),
	}
	if request.CPU != nil {
		target.share = request.CPUShare
	}
	if target.storage < metadata.StorageQuota {
		return microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationResize,
			"root disk cannot shrink from %d GiB to %d GiB",
			metadata.StorageQuota,
			target.storage,
		)
	}
	targetResources := admission.Footprint(
		target.cpu,
		target.memory,
		target.storage+metadata.AdditionalDiskQuota,
		target.gpu,
	).WithCPUShare(target.share)
	targetResources.NetworkSlots = admissionInstance(metadata).NetworkSlots()
	if err := m.admission.ValidateShape(instanceID, targetResources); err != nil {
		return err
	}
	claim := admission.Resources{DiskGiB: targetResources.DiskGiB, NetworkSlots: targetResources.NetworkSlots}
	m.templates.ReclaimDisk(ctx, m.admission.Growth([]admission.Allocation{{ID: instanceID, Resources: claim}}).DiskGiB)
	reservation, err := m.admission.Reserve(ctx, instanceID, claim)
	if err != nil {
		return err
	}
	defer reservation.Finish()
	if len(metadata.GPUAssignments) > 0 {
		if err := m.releaseGPUDevices(ctx, &metadata); err != nil {
			return fmt.Errorf("release stale GPU lease before resize: %w", err)
		}
	}
	if target.storage > metadata.StorageQuota {
		if err := m.growWritableDisks(ctx, metadata, target.storage); err != nil {
			return err
		}
	}
	target.apply(&metadata)
	return m.writeInstance(metadata)
}

type resizeTarget struct {
	cpu     int64
	share   *microvm.CPUShare
	gpu     int64
	memory  int64
	storage int64
}

func (target resizeTarget) apply(metadata *instancestore.Record) {
	metadata.CPUQuota = target.cpu
	metadata.GPUQuota = target.gpu
	metadata.MemoryQuota = target.memory
	metadata.StorageQuota = target.storage
	metadata.RawRequest.CPUQuota = target.cpu
	metadata.RawRequest.CPUShare = target.share
	metadata.RawRequest.GPUQuota = target.gpu
	metadata.RawRequest.MemoryQuota = target.memory
	metadata.RawRequest.StorageQuota = target.storage
	if metadata.GPUQuota == 0 {
		metadata.PCIDevices = nil
	}
}

func (m *Manager) readResizableInstance(instanceID string, request microvm.ResizeRequest) (instancestore.Record, error) {
	metadata, err := instancestore.Read(m.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) {
		return instancestore.Record{}, microvm.Errorf(
			microvm.CodeNotFound,
			operationResize,
			"instance %s not found",
			instanceID,
		)
	}
	if err != nil {
		return instancestore.Record{}, err
	}
	if err := m.admitAssignmentGeneration(&metadata, request.AssignmentGeneration); err != nil {
		return instancestore.Record{}, err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionResize, metadata.State); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}

func resizedValue(requested *int64, current int64) int64 {
	if requested == nil {
		return current
	}
	return *requested
}
