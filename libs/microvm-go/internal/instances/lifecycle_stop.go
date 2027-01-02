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
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const (
	stopPersistIntentPhase = "persist_intent_ms"
	stopDrainPhase         = "drain_ms"
	stopQuiescePhase       = "quiesce_ms"
	stopVMMPhase           = "vmm_stop_ms"
	stopReleasePhase       = "release_ms"
	stopCommitPhase        = "commit_ms"

	operationForceStopVolumes = "force_stop"
)

func (m *Manager) Stop(ctx context.Context, instanceID string, options microvm.StopRequest) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.stopLocked(ctx, instanceID, options)
}

func (m *Manager) stopLocked(ctx context.Context, instanceID string, options microvm.StopRequest) error {
	startedAt := time.Now()
	metadata, stopping, err := m.loadStopTarget(instanceID, options)
	if err != nil {
		return err
	}
	if !stopping {
		if options.EngineStop {
			return nil
		}
		return m.cancelPendingRestart(&metadata)
	}
	m.admission.BeginRelease(instanceID)
	defer m.admission.EndRelease(instanceID)
	timer := &vm.PhaseTimer{}
	previous := metadata
	blockRestarts(&metadata, stopBlockedReason(previous.State, options))
	if err := timer.Time(stopPersistIntentPhase, func() error {
		return m.PersistState(&metadata, microvm.StateStopping)
	}); err != nil {
		return fmt.Errorf("persist stopping instance state: %w", err)
	}
	halted, err := m.haltInstanceVMM(ctx, &metadata, previous, options, timer)
	if err != nil {
		return err
	}
	stopErr := halted.stopErr
	releaseErr := timer.Time(stopReleasePhase, func() error {
		return m.releaseGPUDevices(ctx, &metadata)
	})
	if releaseErr != nil {
		return errors.Join(stopErr, releaseErr)
	}
	snapshotCleanupErr := m.resetStoppedInstance(&metadata, halted.termination)
	if err := timer.Time(stopCommitPhase, func() error {
		return m.PersistState(&metadata, microvm.StateStopped)
	}); err != nil {
		return errors.Join(stopErr, snapshotCleanupErr, fmt.Errorf("persist stopped instance state: %w", err))
	}
	m.logger.InfoContext(ctx, "microVM instance stopped", append([]any{
		"instance_id", metadata.ID,
		"quiesced", halted.quiesced,
		"total_ms", time.Since(startedAt).Milliseconds(),
	}, timer.Attributes()...)...)
	return errors.Join(stopErr, snapshotCleanupErr)
}

func (m *Manager) cancelPendingRestart(metadata *instancestore.Record) error {
	if metadata.State != microvm.StateStopped || metadata.RestartPolicy == nil ||
		metadata.RestartStatus.BlockedReason == microvm.RestartBlockedManualStop {
		return nil
	}
	metadata.RestartStatus = microvm.RestartStatus{BlockedReason: microvm.RestartBlockedManualStop}
	if err := m.writeInstance(*metadata); err != nil {
		return fmt.Errorf("cancel the pending automatic restart: %w", err)
	}
	return nil
}

func (m *Manager) loadStopTarget(instanceID string, options microvm.StopRequest) (instancestore.Record, bool, error) {
	if options.GracePeriod != nil && *options.GracePeriod < 0 {
		return instancestore.Record{}, false, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationStop,
			"stop grace period must not be negative",
		)
	}
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return instancestore.Record{}, false, err
	}
	if err := m.admitAssignmentGeneration(&metadata, options.AssignmentGeneration); err != nil {
		return instancestore.Record{}, false, err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionStop, metadata.State); err != nil {
		return instancestore.Record{}, false, err
	}
	if metadata.State == microvm.StateStopped {
		return metadata, false, nil
	}
	return metadata, true, nil
}

func (m *Manager) revertFailedStop(
	ctx context.Context,
	instance *vm.VM,
	metadata *instancestore.Record,
	previous instancestore.Record,
	cause error,
) error {
	if !instance.Running(ctx) {
		return cause
	}
	metadata.RestartStatus = previous.RestartStatus
	return errors.Join(cause, annotate(
		"restore the instance state after a failed stop",
		m.PersistState(metadata, previous.State),
	))
}

func stopBlockedReason(runtimeState microvm.State, options microvm.StopRequest) microvm.RestartBlockedReason {
	if options.EngineStop && runtimeState == microvm.StateStarted {
		return microvm.RestartBlockedEngineStop
	}
	return microvm.RestartBlockedManualStop
}

func blockRestarts(metadata *instancestore.Record, reason microvm.RestartBlockedReason) {
	if metadata.RestartPolicy != nil {
		metadata.RestartStatus = microvm.RestartStatus{BlockedReason: reason}
	}
}

func (m *Manager) resetStoppedInstance(metadata *instancestore.Record, termination *guest.Termination) error {
	now := time.Now().UTC()
	metadata.PID = 0
	metadata.StoppedAt = &now
	metadata.SnapshotIdentityQuiesced = false
	metadata.RestoreIdentityPending = false
	metadata.SnapshotControlAuthToken = ""
	metadata.RestoreControlAuthToken = ""
	metadata.Termination = termination
	metadata.ClearPodStatus()
	return m.snapshots.DiscardLatest(metadata.ID)
}
