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
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func (m *Manager) volumeInstance(metadata instancestore.Record) volumes.Instance {
	spec := records.VMSpec(metadata)
	return volumes.Instance{
		ID: metadata.ID, VsockSocket: metadata.VsockSocket, ControlAuthToken: metadata.ControlAuthToken,
		MemoryBytes: spec.MemoryBytes(), Attachments: records.MountedVolumes(metadata.VolumeAttachments), VM: m.launcher.VM(spec),
	}
}

func (m *Manager) HoldInstance(ctx context.Context, instanceID string, use func(volumes.Instance, microvm.State) error) error {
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
	metadata.VolumeAttachments = append(metadata.VolumeAttachments, records.MountedVolumeRecords(attached)...)
	if err != nil {
		return err
	}
	firstVolume := len(metadata.VolumeAttachments) - len(attached)
	for index, mounted := range attached {
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{
			Path: mounted.DiskPath, Serial: guestconfig.VolumeDiskSerial(firstVolume + index), Format: vmm.DiskFormatEXT4, Readonly: mounted.ReadOnly,
		})
	}
	return nil
}

func volumeAttachments(instances map[string]instancestore.Record) map[string][]volumes.MountedVolume {
	attachments := make(map[string][]volumes.MountedVolume, len(instances))
	for instanceID, instance := range instances {
		attachments[instanceID] = records.MountedVolumes(instance.VolumeAttachments)
	}
	return attachments
}
