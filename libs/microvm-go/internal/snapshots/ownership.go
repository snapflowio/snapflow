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

package snapshots

import (
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func ClaimDirectory(metadata *instancestore.Record, directory string) error {
	identity, err := fileIdentity(directory)
	if err != nil {
		return fmt.Errorf("identify the instance snapshot: %w", err)
	}
	metadata.ClaimSnapshot(identity)
	return nil
}

func (m *Manager) OwnsLatest(metadata instancestore.Record) bool {
	if metadata.OwnSnapshot == nil {
		return false
	}
	identity, err := fileIdentity(m.paths.InstanceLatestSnapshot(metadata.ID))
	return err == nil && metadata.OwnSnapshot.Owns(identity)
}

func (m *Manager) Forget(metadata *instancestore.Record) error {
	metadata.OwnSnapshot = nil
	metadata.SnapshotIdentityQuiesced = false
	metadata.RestoreIdentityPending = false
	metadata.SnapshotControlAuthToken = ""
	metadata.RestoreControlAuthToken = ""
	metadata.SnapshotVMMVersion = ""
	return m.DiscardLatest(metadata.ID)
}

func (m *Manager) Promote(instanceID string) error {
	latest := m.paths.InstanceLatestSnapshot(instanceID)
	if err := os.Rename(m.paths.InstanceStagedSnapshot(instanceID), latest); err != nil {
		return fmt.Errorf("promote the standby snapshot: %w", err)
	}
	if err := fileio.SyncPaths(latest); err != nil {
		return fmt.Errorf("commit the standby snapshot promotion: %w", err)
	}
	return nil
}

func (m *Manager) SettleInterrupted(metadata instancestore.Record, sourceRunning bool) error {
	if !sourceRunning {
		if err := m.promoteOwned(metadata); err != nil {
			return err
		}
	}
	return m.removeDiscarded(metadata.ID)
}

func (m *Manager) promoteOwned(metadata instancestore.Record) error {
	if metadata.OwnSnapshot == nil {
		return nil
	}
	identity, err := fileIdentity(m.paths.InstanceStagedSnapshot(metadata.ID))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("identify the staged standby snapshot: %w", err)
	}
	if !metadata.OwnSnapshot.Owns(identity) {
		return nil
	}
	if err := fileio.RemoveAll(m.paths.InstanceLatestSnapshot(metadata.ID), "standby snapshot replaced by the staged one"); err != nil {
		return err
	}
	return m.Promote(metadata.ID)
}
