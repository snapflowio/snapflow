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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (m *Manager) startMemoryPrefetch(ctx context.Context, instanceID, snapshotDir string) context.CancelFunc {
	if !m.features.Restore {
		return func() {}
	}
	prefetchCtx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	m.background.Go(func() {
		defer cancel()
		m.launcher.PrefetchWorkingSet(prefetchCtx, instanceID, snapshotDir)
	})
	return cancel
}

func (m *Manager) recordMemoryWorkingSet(ctx context.Context, instanceID string, process vmm.Process) {
	if !m.features.Restore {
		return
	}
	recordCtx := context.WithoutCancel(ctx)
	m.background.Go(func() {
		guard, err := m.lifecycle.ReadLock(recordCtx, instanceID)
		if err != nil {
			m.logger.WarnContext(recordCtx, "could not lock the instance to record its guest memory working set", "instance_id", instanceID, "error", err)
			return
		}
		defer guard.Release()
		metadata, err := m.readInstance(instanceID)
		if err != nil {
			m.logger.WarnContext(recordCtx, "could not record the restored guest memory working set", "instance_id", instanceID, "error", err)
			return
		}
		if metadata.State != microvm.StateStarted || metadata.PID != process.PID || !process.Running() {
			m.logger.DebugContext(recordCtx, "skipped the guest memory working set of a VMM that already stopped", "instance_id", instanceID)
			return
		}
		m.launcher.RecordWorkingSet(recordCtx, instanceID, process.PID)
	})
}
