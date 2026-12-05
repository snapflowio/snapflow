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

	"github.com/snapflowio/microvm-go"
)

func (m *Manager) snapshot(ctx context.Context, volumeID, destination string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	lock := m.lock(volumeID)
	lock.RLock()
	defer lock.RUnlock()
	if _, err := load(m.paths, volumeID); err != nil {
		return err
	}
	if err := m.store.Snapshot(ctx, volumeID, destination); err != nil {
		return fmt.Errorf("snapshot volume %s: %w", volumeID, err)
	}
	return nil
}

func (m *Manager) snapshotDetached(ctx context.Context, volumeID, destination string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	lock := m.lock(volumeID)
	lock.Lock()
	defer lock.Unlock()
	volume, err := load(m.paths, volumeID)
	if err != nil {
		return err
	}
	if volume.Attachment != nil {
		return ErrInUse
	}
	if err := m.store.Snapshot(ctx, volumeID, destination); err != nil {
		return fmt.Errorf("snapshot detached volume %s: %w", volumeID, err)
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
	volume, err := load(m.paths, volumeID)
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
	volumeSize := volume.SizeGiB * microvm.BytesPerGiB
	if info.Size() > volumeSize {
		return fmt.Errorf("restored volume has size %d, larger than the volume size %d", info.Size(), volumeSize)
	}
	if info.Size() < volumeSize {
		if err := m.filesystems.grow(ctx, request.Source, volumeSize, nil); err != nil {
			return fmt.Errorf("grow restored volume image to %d bytes: %w", volumeSize, err)
		}
	}
	if err := m.store.Restore(ctx, volumeID, request.Source, volumeSize); err != nil {
		return fmt.Errorf("restore %s volume data: %w", m.store.Kind(), err)
	}
	volume.UpdatedAt = time.Now().UTC()
	if err := save(m.paths, volume); err != nil {
		return fmt.Errorf("save restored volume metadata: %w", err)
	}
	return nil
}
