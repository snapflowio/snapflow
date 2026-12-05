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

	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/snapshots"
)

func (m *Manager) removeInstanceStateDirectories(instanceID string) error {
	err := os.RemoveAll(m.paths.InstanceDir(instanceID))
	if err == nil {
		err = m.jailIdentities.Release(instanceID)
	}
	m.admission.Refresh(instanceID)
	m.admission.RequestSample()
	return err
}

func (m *Manager) cleanupExitedRuntimeArtifacts(ctx context.Context, metadata instancestore.Record) error {
	cleanupErrors := []error{
		annotate(
			"remove stale VMM PID record",
			removeStaleRuntimeArtifact(m.paths.InstancePID(metadata.ID)),
		),
		annotate(
			"remove stale VMM API socket",
			snapshots.RemoveStaleSocket(ctx, metadata.SocketPath, vmSpec(metadata).Slot()),
		),
		annotate(
			"remove stale VMM vsock socket",
			snapshots.RemoveStaleSocket(ctx, metadata.VsockSocket, vmSpec(metadata).Slot()),
		),
	}
	if err := errors.Join(cleanupErrors...); err != nil {
		return fmt.Errorf("clean exited runtime artifacts for %s: %w", metadata.ID, err)
	}
	return nil
}

func (m *Manager) instanceStateExists(instanceID string) bool {
	_, err := os.Stat(m.paths.InstanceDir(instanceID))
	return !errors.Is(err, os.ErrNotExist)
}
