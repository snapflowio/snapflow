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
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func (m *Manager) volumeInstance(metadata instancestore.Record) volumes.Instance {
	spec := vmSpec(metadata)
	return volumes.Instance{
		ID: metadata.ID, VsockSocket: metadata.VsockSocket, ControlAuthToken: metadata.ControlAuthToken,
		MemoryBytes: spec.MemoryBytes(), Attachments: mountedVolumes(metadata.VolumeAttachments), VM: m.launcher.VM(spec),
	}
}

func (m *Manager) holdVolumeInstance(ctx context.Context, instanceID string, use func(volumes.Instance, microvm.State) error) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock for volume backup: %w", err)
	}
	defer guard.Release()
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		return fmt.Errorf("read attached instance for volume backup: %w", err)
	}
	return use(m.volumeInstance(metadata), metadata.State)
}

func (m *Manager) prepareVolumeAttachments(ctx context.Context, metadata *instancestore.Record, requested []microvm.VolumeAttachment) error {
	attached, err := m.volumes.AttachAll(ctx, metadata.ID, requested)
	metadata.VolumeAttachments = append(metadata.VolumeAttachments, mountedVolumeRecords(attached)...)
	if err != nil {
		return err
	}
	for _, mounted := range attached {
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{
			Path: mounted.DiskPath, Readonly: mounted.ReadOnly,
		})
	}
	return nil
}

func volumeAttachments(instances map[string]instancestore.Record) map[string][]volumes.MountedVolume {
	attachments := make(map[string][]volumes.MountedVolume, len(instances))
	for instanceID, instance := range instances {
		attachments[instanceID] = mountedVolumes(instance.VolumeAttachments)
	}
	return attachments
}

func (m *Manager) EnsureVolume(ctx context.Context, request microvm.EnsureVolumeRequest) (microvm.Volume, error) {
	volume, err := m.volumes.Ensure(ctx, request)
	if err != nil {
		return microvm.Volume{}, err
	}
	return volume.Info(), nil
}

func (m *Manager) DeleteVolume(ctx context.Context, volumeID string) error {
	return m.volumes.Delete(ctx, volumeID)
}

func (m *Manager) ResizeVolume(ctx context.Context, volumeID string, targetSizeGiB int64) (microvm.Volume, error) {
	volume, err := m.volumes.Resize(ctx, volumeID, targetSizeGiB)
	if err != nil {
		return microvm.Volume{}, err
	}
	return volume.Info(), nil
}

func (m *Manager) RestoreVolumeBackup(ctx context.Context, volumeID string, request microvm.RestoreVolumeRequest) error {
	return m.volumes.RestoreBackup(ctx, volumeID, request)
}

func (m *Manager) CreateInstanceVolumeBackup(ctx context.Context, instanceID string, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
	return m.volumes.BackUpAttached(ctx, instanceID, request)
}

func (m *Manager) CreateDetachedVolumeBackup(ctx context.Context, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
	return m.volumes.BackUpDetached(ctx, request)
}
