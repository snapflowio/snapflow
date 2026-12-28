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
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) ValidateStandby(metadata instancestore.Record, snapshotDir string) error {
	if info, statErr := os.Stat(snapshotDir); statErr != nil || !info.IsDir() {
		return microvm.Errorf(
			microvm.CodeStandbySnapshotMissing,
			OperationRestore,
			"instance does not have a standby snapshot to restore",
		)
	}
	if !m.OwnsLatest(metadata) {
		return microvm.Errorf(
			microvm.CodeStandbySnapshotNotOwned,
			OperationRestore,
			"the standby snapshot was not taken of this instance's current state",
		)
	}
	if !metadata.SnapshotIdentityQuiesced || metadata.SnapshotControlAuthToken == "" {
		return microvm.Errorf(
			microvm.CodeStandbySnapshotMissing,
			OperationRestore,
			"instance standby snapshot does not contain a restorable guest identity",
		)
	}
	return nil
}

func (m *Manager) ReleaseRestored(metadata *instancestore.Record) error {
	owned := metadata.OwnSnapshot
	metadata.OwnSnapshot = nil
	if err := m.persist.PersistState(metadata, microvm.StateRestoring); err != nil {
		metadata.OwnSnapshot = owned
		return fmt.Errorf("release the restored snapshot before the guest resumes: %w", err)
	}
	if err := fileio.SyncParent(m.paths.InstanceMetadata(metadata.ID)); err != nil {
		return fmt.Errorf("commit the restored snapshot release before the guest resumes: %w", err)
	}
	return nil
}
