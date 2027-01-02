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
	"os"
	"time"

	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go/internal/volumes/backup"
)

func (m *Manager) captureAttached(ctx context.Context, item *backup.Work) error {
	if err := context.Cause(ctx); err != nil {
		return err
	}
	lock := m.lock(item.VolumeID)
	lock.RLock()
	defer lock.RUnlock()
	if _, err := m.load(item.VolumeID); err != nil {
		return err
	}
	if err := m.capture(ctx, item); err != nil {
		return fmt.Errorf("capture volume %s: %w", item.VolumeID, err)
	}
	return nil
}

func (m *Manager) restore(ctx context.Context, volumeID string, request restoreRequest) (returnErr error) {
	if err := ctx.Err(); err != nil {
		return err
	}
	lock := m.lock(volumeID)
	lock.Lock()
	defer lock.Unlock()
	volume, err := m.load(volumeID)
	if err != nil {
		return err
	}
	if volume.Attachment != nil &&
		(volume.Attachment.InstanceID != request.InstanceID ||
			volume.Attachment.Generation != request.Generation ||
			volume.Attachment.FencingToken != request.FencingToken) {
		return fmt.Errorf("%w: restore fence does not match the active attachment", ErrFenceRejected)
	}
	info, err := os.Stat(request.Source)
	if err != nil {
		return fmt.Errorf("stat restored volume: %w", err)
	}
	volumeSize := volume.SizeGiB * units.GiB
	if info.Size() > volumeSize {
		return fmt.Errorf("restored volume has size %d, larger than the volume size %d", info.Size(), volumeSize)
	}
	if info.Size() < volumeSize {
		if err := m.filesystems.GrowInPlace(ctx, request.Source, volumeSize); err != nil {
			return fmt.Errorf("grow restored volume image to %d bytes: %w", volumeSize, err)
		}
	}
	if err := m.store.Restore(ctx, volumeID, request.Source, volumeSize); err != nil {
		return fmt.Errorf("restore %s volume data: %w", m.store.Kind(), err)
	}
	if err := m.store.Preallocate(volumeID, volumeSize); err != nil {
		return fmt.Errorf("hold the disk space of the restored volume: %w", err)
	}
	volume.UpdatedAt = time.Now().UTC()
	if err := m.save(volume); err != nil {
		return fmt.Errorf("save restored volume metadata: %w", err)
	}
	return nil
}
