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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

func (m *Manager) Ensure(ctx context.Context, request microvm.EnsureVolumeRequest) (Volume, error) {
	var volume Volume
	err := m.withAdmission(ctx, request.ID, request.SizeGiB, func() error {
		ensured, err := m.ensure(ctx, request)
		volume = ensured
		return err
	})
	return volume, err
}

func (m *Manager) Resize(ctx context.Context, volumeID string, targetSizeGiB int64) (Volume, error) {
	var volume Volume
	err := m.withAdmission(ctx, volumeID, targetSizeGiB, func() error {
		resized, err := m.resize(ctx, volumeID, targetSizeGiB)
		volume = resized
		return err
	})
	return volume, err
}

func (m *Manager) Delete(ctx context.Context, volumeID string) error {
	lock := m.lock(admission.VolumeID(volumeID))
	lock.Lock()
	defer lock.Unlock()
	if err := m.delete(ctx, volumeID); err != nil {
		return err
	}
	m.admission.Remove(admission.VolumeID(volumeID))
	return nil
}

func (m *Manager) withAdmission(ctx context.Context, volumeID string, sizeGiB int64, apply func() error) error {
	id := admission.VolumeID(volumeID)
	lock := m.lock(id)
	lock.Lock()
	defer lock.Unlock()
	previous := m.admission.Allocation(id)
	target := admission.Allocation{ID: id, Resources: admission.Resources{DiskGiB: max(sizeGiB, previous.DiskGiB)}}
	if growth := m.admission.Growth([]admission.Allocation{target}).DiskGiB; growth > 0 && m.reclaimDisk != nil {
		m.reclaimDisk(ctx, growth)
	}
	if err := m.admission.Admit(ctx, id, target.Resources); err != nil {
		return fmt.Errorf("admit volume %s: %w", volumeID, err)
	}
	if err := apply(); err != nil {
		m.restoreAllocation(id, previous)
		return err
	}
	return nil
}

func (m *Manager) Allocations(ctx context.Context) ([]admission.Allocation, error) {
	stored, err := m.readAll(ctx)
	if err != nil {
		return nil, err
	}
	allocations := make([]admission.Allocation, 0, len(stored.volumes)+len(stored.unreadable))
	for _, volume := range stored.volumes {
		allocations = append(allocations, diskAllocation(volume.ID, volume.SizeGiB))
	}
	for volumeID := range stored.unreadable {
		bytes, err := blockstore.ImageBytes(m.paths.VolumeData(volumeID))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			m.logger.WarnContext(ctx, "could not measure a volume whose record cannot be read", "volume_id", volumeID, "error", err)
			continue
		}
		allocations = append(allocations, diskAllocation(volumeID, admission.DiskGiB(bytes)))
	}
	return allocations, nil
}

func diskAllocation(volumeID string, sizeGiB int64) admission.Allocation {
	return admission.Allocation{ID: admission.VolumeID(volumeID), Resources: admission.Resources{DiskGiB: sizeGiB}}
}

func (m *Manager) restoreAllocation(id string, previous admission.Resources) {
	if previous == (admission.Resources{}) {
		m.admission.Remove(id)
		return
	}
	m.admission.Set(id, previous)
}

func (v Volume) Info() microvm.Volume {
	result := microvm.Volume{
		ID: v.ID, SizeGiB: v.SizeGiB,
		Filesystem: v.Filesystem, Generation: v.Generation,
		CreatedAt: v.CreatedAt,
	}
	if v.Attachment != nil {
		result.Attachment = &microvm.VolumeAttachment{
			ID: v.ID, SizeGiB: v.SizeGiB,
			Filesystem: v.Filesystem, MountPath: v.Attachment.MountPath, Subpath: v.Attachment.Subpath,
			ReadOnly: v.Attachment.ReadOnly, Generation: v.Attachment.Generation,
			FencingToken: v.Attachment.FencingToken,
		}
	}
	return result
}
