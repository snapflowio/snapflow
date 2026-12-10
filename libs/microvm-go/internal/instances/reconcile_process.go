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
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) reconcileLiveProcess(
	ctx context.Context,
	metadata *instancestore.Record,
	process cloudhypervisor.Process,
) (cloudhypervisor.Process, microvm.State, error) {
	nextState := metadata.State
	if metadata.TemplateSeed {
		return m.terminateInterruptedSeed(ctx, *metadata, process)
	}
	var err error
	if nextState == microvm.StateCreating || nextState == microvm.StateStarting {
		if process, err = m.reconcileInFlightStartup(ctx, *metadata, process); err != nil || !process.Running() {
			return process, nextState, err
		}
	}
	if metadata.RestoreIdentityPending {
		if err := m.launcher.Terminate(ctx, process); err != nil {
			return process, nextState, fmt.Errorf("terminate restore with uncommitted guest identity: %w", err)
		}
		metadata.PID = 0
		return cloudhypervisor.Process{}, microvm.StateRestoring, nil
	}
	if metadata.SnapshotIdentityQuiesced {
		if process, err = m.reconcileQuiescedSource(ctx, metadata, process); err != nil || !process.Running() {
			return process, nextState, err
		}
		nextState = metadata.State
	}
	return m.settleLiveState(ctx, metadata, process, nextState)
}

func (m *Manager) terminateInterruptedSeed(
	ctx context.Context,
	metadata instancestore.Record,
	process cloudhypervisor.Process,
) (cloudhypervisor.Process, microvm.State, error) {
	m.logger.WarnContext(ctx, "terminating interrupted runtime template seed", "instance_id", metadata.ID, "state", metadata.State)
	if err := m.launcher.Terminate(ctx, process); err != nil {
		return process, metadata.State, fmt.Errorf("terminate interrupted runtime template seed: %w", err)
	}
	return cloudhypervisor.Process{}, metadata.State, nil
}

func (m *Manager) reconcileInFlightStartup(ctx context.Context, metadata instancestore.Record, process cloudhypervisor.Process) (cloudhypervisor.Process, error) {
	readinessErr := m.awaitInFlightStartup(ctx, metadata, process)
	if readinessErr == nil {
		return process, nil
	}
	m.logger.WarnContext(ctx, "terminating incomplete runtime startup", "instance_id", metadata.ID, "error", readinessErr)
	if err := m.launcher.Terminate(ctx, process); err != nil {
		return process, errors.Join(readinessErr, fmt.Errorf("terminate incomplete runtime startup: %w", err))
	}
	return cloudhypervisor.Process{}, nil
}

func (m *Manager) awaitInFlightStartup(ctx context.Context, metadata instancestore.Record, process cloudhypervisor.Process) error {
	client, err := guestcontrol.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		return fmt.Errorf("create instance readiness client: %w", err)
	}
	defer client.Close()
	instance := m.launcher.VM(vmSpec(metadata))
	if err := instance.WaitForGuestWith(ctx, process, client); err != nil {
		return err
	}
	if err := instance.WaitForServices(ctx, process, client); err != nil {
		return err
	}
	return instance.WaitForWorkload(ctx, process, client)
}

func (m *Manager) reconcileQuiescedSource(ctx context.Context, metadata *instancestore.Record, process cloudhypervisor.Process) (cloudhypervisor.Process, error) {
	recoverErr := m.recoverQuiescedSnapshotSource(ctx, metadata)
	if recoverErr == nil {
		return m.launcher.VM(vmSpec(*metadata)).Process(ctx), nil
	}
	m.logger.WarnContext(
		ctx, "failed to recover quiesced snapshot source; stopping inconsistent VM",
		"instance_id", metadata.ID,
		"error", recoverErr,
	)
	if err := m.launcher.Terminate(ctx, process); err != nil {
		return process, errors.Join(recoverErr, fmt.Errorf("terminate unrecoverable snapshot source: %w", err))
	}
	return cloudhypervisor.Process{}, nil
}

func (m *Manager) settleLiveState(ctx context.Context, metadata *instancestore.Record, process cloudhypervisor.Process, nextState microvm.State) (cloudhypervisor.Process, microvm.State, error) {
	switch nextState {
	case microvm.StateCreating, microvm.StateStarting, microvm.StateRestoring:
		metadata.StartedAt = timePointer(time.Now().UTC())
		metadata.StoppedAt = nil
		return process, microvm.StateStarted, nil
	case microvm.StateStarted, microvm.StatePaused:
		return process, nextState, nil
	default:
		if err := m.launcher.Terminate(ctx, process); err != nil {
			return process, nextState, fmt.Errorf("terminate VMM inconsistent with persisted state %s: %w", nextState, err)
		}
		return cloudhypervisor.Process{}, nextState, nil
	}
}

func (m *Manager) reconcileExitedProcess(
	ctx context.Context,
	metadata instancestore.Record,
	nextState microvm.State,
) (instancestore.Record, error) {
	if err := m.cleanupExitedRuntimeArtifacts(ctx, metadata); err != nil {
		return metadata, err
	}
	metadata.PID = 0
	if err := m.releaseGPUDevices(ctx, &metadata); err != nil {
		return metadata, fmt.Errorf("release stale instance GPU lease: %w", err)
	}
	now := time.Now().UTC()
	metadata.StoppedAt = &now
	if metadata.RunningMeter.Since != nil {
		meterRunningTransition(&metadata.RunningMeter, microvm.StateStopped, lastObservedRunning(metadata.RunningMeter))
	}
	if nextState == microvm.StateDestroying || nextState == microvm.StateDestroyed {
		return metadata, m.removeDestroyedInstance(ctx, metadata)
	}
	nextState = exitedProcessState(metadata, nextState, m.snapshots.OwnsLatest(metadata))
	if nextState != microvm.StateStandby {
		if err := m.snapshots.Forget(&metadata); err != nil {
			return metadata, fmt.Errorf("discard the snapshot the instance does not own: %w", err)
		}
	}
	if nextState == microvm.StateStopped && unplannedStop(metadata.State) {
		if err := m.readWorkloadExit(&metadata); err != nil {
			m.logger.WarnContext(ctx, "failed to read instance workload exit status", "instance_id", metadata.ID, "error", err)
		}
		recordUnplannedStop(&metadata, interruptedByRestartReason, metadata.State == microvm.StateStarted, now)
	}
	return metadata, m.PersistState(&metadata, nextState)
}

func exitedProcessState(metadata instancestore.Record, nextState microvm.State, ownsSnapshot bool) microvm.State {
	if metadata.SnapshotIdentityQuiesced && !metadata.RestoreIdentityPending && ownsSnapshot {
		nextState = microvm.StateStandby
	}
	switch nextState {
	case microvm.StateRestoring, microvm.StateStandby:
		if ownsSnapshot {
			return microvm.StateStandby
		}
		return microvm.StateStopped
	case microvm.StateCreating, microvm.StateStarting, microvm.StatePullingImage:
		return microvm.StateError
	case microvm.StateStarted, microvm.StatePaused, microvm.StateStopping, microvm.StateResizing:
		return microvm.StateStopped
	default:
		return nextState
	}
}

func unplannedStop(previous microvm.State) bool {
	switch previous {
	case microvm.StateStarted, microvm.StatePaused, microvm.StateRestoring,
		microvm.StateStandby, microvm.StateResizing:
		return true
	default:
		return false
	}
}
