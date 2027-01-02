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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (m *Manager) commitStarted(ctx context.Context, metadata *instancestore.Record, process vmm.Process) error {
	if err := vmm.WritePID(m.paths.InstancePID(metadata.ID), process); err != nil {
		terminateErr := m.launcher.Terminate(context.WithoutCancel(ctx), process)
		return errors.Join(
			fmt.Errorf("write VMM pid: %w", err),
			annotate("terminate VMM after PID persistence failure", terminateErr),
		)
	}

	now := time.Now().UTC()
	metadata.PID = process.PID
	metadata.VMMVersion = m.launcher.VMMVersion()
	metadata.StartedAt = &now
	metadata.StoppedAt = nil
	metadata.Termination = nil
	metadata.ClearPodStatus()
	if err := m.PersistState(metadata, microvm.StateStarted); err != nil {
		terminateErr := m.launcher.Terminate(context.WithoutCancel(ctx), process)
		removeErr := fileio.Remove(m.paths.InstancePID(metadata.ID), "VMM pid")
		metadata.PID = 0
		rollbackErr := m.PersistState(metadata, microvm.StateError)
		return errors.Join(
			fmt.Errorf("persist started instance state: %w", err),
			annotate("terminate VMM after state failure", terminateErr),
			annotate("remove VMM pid after state failure", removeErr),
			annotate("persist instance rollback state", rollbackErr),
		)
	}
	m.signalStatusChange()
	return nil
}

func (m *Manager) PersistState(metadata *instancestore.Record,
	next microvm.State,
) error {
	return m.writeRuntimeState(metadata, next, true)
}

func (m *Manager) persistSessionRuntimeState(metadata *instancestore.Record,
	next microvm.State,
) error {
	return m.writeRuntimeState(metadata, next, false)
}

func (m *Manager) writeRuntimeState(metadata *instancestore.Record,
	next microvm.State,
	endsRunningSession bool,
) error {
	if metadata == nil {
		return errors.New("instance metadata is required")
	}
	previousState, previousMeter, previousSnapshot := metadata.State, metadata.UsageMeter.Running, metadata.OwnSnapshot
	if endsRunningSession {
		records.MeterRunningTransition(&metadata.UsageMeter.Running, next, time.Now().UTC())
	}
	metadata.State = next
	if next == microvm.StateStarted {
		metadata.OwnSnapshot = nil
	}
	if err := m.writeInstance(*metadata); err != nil {
		metadata.State, metadata.UsageMeter.Running, metadata.OwnSnapshot = previousState, previousMeter, previousSnapshot
		return err
	}
	return nil
}
