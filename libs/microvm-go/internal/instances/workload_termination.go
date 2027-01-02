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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/log"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const (
	unexpectedExitReason       = "the workload VM exited unexpectedly"
	interruptedByRestartReason = "the workload VM stopped while the machine daemon was restarting"
	crashLoopReasonFormat      = "automatic restarts stopped after %d attempts: %s"
	refusedRestartReasonFormat = "the last restart failed: %s; before that, %s"
	killedAfterGraceFormat     = "the workload did not stop within the %s grace period and was killed"
	forceStoppedReason         = "the workload VM was force stopped"
)

func (m *Manager) recordUnexpectedExit(ctx context.Context, metadata *instancestore.Record) error {
	if err := m.readWorkloadExit(metadata); err != nil {
		m.logger.WarnContext(ctx, "failed to read instance workload exit status", "instance_id", metadata.ID, "error", err)
	}
	if err := m.launcher.VM(records.VMSpec(*metadata)).Stop(ctx, microvm.StopRequest{Force: true}); err != nil {
		return fmt.Errorf("clean up exited instance process resources: %w", err)
	}
	if err := m.releaseGPUDevices(ctx, metadata); err != nil {
		return fmt.Errorf("release GPU lease after unexpected instance exit: %w", err)
	}
	now := time.Now().UTC()
	restart := metadata.State == microvm.StateStarted
	metadata.PID = 0
	metadata.StoppedAt = &now
	recordUnplannedStop(metadata, unexpectedExitReason, restart, now)
	if err := m.PersistState(metadata, microvm.StateStopped); err != nil {
		return fmt.Errorf("persist unexpected instance exit: %w", err)
	}
	m.signalStatusChange()
	return nil
}

func recordUnplannedStop(metadata *instancestore.Record, reason string, restart bool, now time.Time) {
	if metadata.Termination == nil {
		metadata.Termination = microvm.CrashedTermination(reason, now)
	}
	metadata.ClearPodStatus()
	metadata.RestartStatus.LastReason = microvm.RestartUnexpectedExit
	if !restart {
		metadata.RestartStatus.BlockedReason = microvm.RestartBlockedInterrupted
		metadata.RestartStatus.NextAttemptAt = nil
		return
	}
	if metadata.RestartPolicy.ShouldRestart(metadata.Termination) {
		metadata.RestartStatus = metadata.RestartPolicy.Schedule(metadata.RestartStatus, now)
	}
}

func (m *Manager) readWorkloadExit(metadata *instancestore.Record) error {
	if metadata == nil || metadata.Termination != nil {
		return nil
	}
	termination, err := m.latestWorkloadExit(*metadata)
	if err != nil {
		return err
	}
	metadata.Termination = termination
	return nil
}

func (m *Manager) latestWorkloadExit(metadata instancestore.Record) (*guest.Termination, error) {
	record, found, err := guestlog.ReadLatestExit(
		m.paths.InstanceAppLog(metadata.ID),
		metadata.BootConsoleOffset,
		metadata.GenerationID,
	)
	if errors.Is(err, os.ErrNotExist) || (err == nil && !found) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	termination := record.Termination(time.Now().UTC())
	return &termination, nil
}

func (m *Manager) WorkloadExit(ctx context.Context, instanceID string) (*guest.Termination, error) {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return nil, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	state, err := m.stateLocked(ctx, instanceID)
	if err != nil {
		return nil, fmt.Errorf("deduce instance state: %w", err)
	}
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return nil, err
	}
	switch state {
	case microvm.StateStopped:
		return metadata.Termination, nil
	case microvm.StateStarted:
		return m.latestWorkloadExit(metadata)
	default:
		return nil, nil
	}
}

func (m *Manager) clearBootConsole(metadata *instancestore.Record) error {
	if err := os.Truncate(m.paths.InstanceAppLog(metadata.ID), 0); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("clear the instance console log before boot: %w", err)
	}
	metadata.BootConsoleOffset = 0
	return nil
}

func (m *Manager) markBootConsole(metadata *instancestore.Record) error {
	offset, err := guestlog.Size(m.paths.InstanceAppLog(metadata.ID))
	if err != nil {
		return fmt.Errorf("measure the instance console log before it resumes: %w", err)
	}
	metadata.BootConsoleOffset = offset
	return nil
}

func (m *Manager) exitedWorkloadTermination(ctx context.Context, metadata *instancestore.Record, runtimeState microvm.State) *guest.Termination {
	if err := m.readWorkloadExit(metadata); err != nil {
		m.logger.WarnContext(ctx, "failed to read instance workload exit status", "instance_id", metadata.ID, "error", err)
	}
	if metadata.Termination == nil && bootedRuntimeState(runtimeState) && runtimeState != microvm.StateStandby {
		return microvm.CrashedTermination(unexpectedExitReason, time.Now())
	}
	return metadata.Termination
}

func (m *Manager) enterCrashLoop(metadata *instancestore.Record, state microvm.State, startErr error) error {
	termination := microvm.CrashedTermination(unexpectedExitReason, time.Now())
	if metadata.Termination != nil {
		*termination = *metadata.Termination
	}
	if startErr != nil {
		termination.Message = fmt.Sprintf(refusedRestartReasonFormat, startErr, termination.Message)
	}
	termination.Message = fmt.Sprintf(crashLoopReasonFormat, metadata.RestartStatus.Attempts, termination.Message)
	termination.Restarts = metadata.RestartStatus.Attempts
	termination.RestartLimitReached = true
	metadata.Termination = termination
	if err := m.PersistState(metadata, state); err != nil {
		return fmt.Errorf("persist crash-looping instance: %w", err)
	}
	m.signalStatusChange()
	return nil
}

func killedAfterGraceTermination(grace time.Duration) *guest.Termination {
	return &guest.Termination{
		Reason:  guest.TerminationKilledAfterGrace,
		Message: fmt.Sprintf(killedAfterGraceFormat, grace),
		At:      time.Now().UTC(),
	}
}

func forceStoppedTermination() *guest.Termination {
	return &guest.Termination{Reason: guest.TerminationForceStopped, Message: forceStoppedReason, At: time.Now().UTC()}
}
