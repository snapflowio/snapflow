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
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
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
	if err := m.delete(ctx, volumeID); err != nil {
		return err
	}
	m.admission.Remove(admission.VolumeID(volumeID))
	return nil
}

func (m *Manager) withAdmission(ctx context.Context, volumeID string, sizeGiB int64, apply func() error) error {
	id := admission.VolumeID(volumeID)
	previous := m.admission.Allocation(id)
	if growth := sizeGiB - previous.DiskGiB; growth > 0 && m.reclaimDisk != nil {
		m.reclaimDisk(ctx, growth)
	}
	if err := m.admission.Admit(id, admission.Resources{DiskGiB: sizeGiB}); err != nil {
		return fmt.Errorf("admit volume %s: %w", volumeID, err)
	}
	if err := apply(); err != nil {
		m.restoreAllocation(id, previous)
		return err
	}
	return nil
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
		ID: v.ID, Name: v.Name, SizeGiB: v.SizeGiB,
		Filesystem: v.Filesystem, Generation: v.Generation,
	}
	if v.Attachment != nil {
		result.Attachment = &microvm.VolumeAttachment{
			ID: v.ID, Name: v.Name, SizeGiB: v.SizeGiB,
			Filesystem: v.Filesystem, MountPath: v.Attachment.MountPath, Subpath: v.Attachment.Subpath,
			ReadOnly: v.Attachment.ReadOnly, Generation: v.Attachment.Generation,
			FencingToken: v.Attachment.FencingToken,
		}
	}
	return result
}
