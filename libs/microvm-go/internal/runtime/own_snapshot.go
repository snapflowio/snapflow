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

package runtime

import (
	"fmt"

	"github.com/snapflowio/microvm-go/internal/state"
)

const standbySnapshotNotOwnedCode = "MICROVM_STANDBY_SNAPSHOT_NOT_OWNED"

func claimSnapshotDirectory(metadata *state.InstanceMetadata, directory string) error {
	identity, err := fileIdentity(directory)
	if err != nil {
		return fmt.Errorf("identify the instance snapshot: %w", err)
	}
	metadata.ClaimSnapshot(identity)
	return nil
}

func (b *Backend) ownsLatestSnapshot(metadata state.InstanceMetadata) bool {
	if metadata.OwnSnapshot == nil {
		return false
	}
	identity, err := fileIdentity(b.paths.InstanceLatestSnapshot(metadata.ID))
	return err == nil && metadata.OwnSnapshot.Owns(identity)
}

func (b *Backend) forgetInstanceSnapshot(metadata *state.InstanceMetadata) error {
	metadata.OwnSnapshot = nil
	metadata.SnapshotIdentityQuiesced = false
	metadata.RestoreIdentityPending = false
	metadata.SnapshotControlAuthToken = ""
	metadata.RestoreControlAuthToken = ""
	metadata.SnapshotVMMVersion = ""
	return b.discardLatestSnapshot(metadata.ID)
}
