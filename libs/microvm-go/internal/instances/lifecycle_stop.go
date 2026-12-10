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
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const (
	stopPersistIntentPhase = "persist_intent_ms"
	stopQuiescePhase       = "quiesce_ms"
	stopVMMPhase           = "vmm_stop_ms"
	stopReleasePhase       = "release_ms"
	stopCommitPhase        = "commit_ms"

	operationForceStopVolumes = "force_stop"
)

func (m *Manager) Stop(ctx context.Context, instanceID string, options microvm.StopRequest) error {
	guard, err := m.lockInstanceMutation(ctx, instanceID)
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
		return m.cancelPendingRestart(&metadata)
	}
	m.admission.BeginRelease(instanceID)
	defer m.admission.EndRelease(instanceID)
	timer := &vm.PhaseTimer{}
	runtimeState := metadata.State
	if err := timer.Time(stopPersistIntentPhase, func() error {
		return m.PersistState(&metadata, microvm.StateStopping)
	}); err != nil {
		return fmt.Errorf("persist stopping instance state: %w", err)
	}
	quiesced, stopErr, err := m.haltInstanceVMM(ctx, &metadata, runtimeState, options, timer)
	if err != nil {
		return err
	}
	releaseErr := timer.Time(stopReleasePhase, func() error {
		return m.releaseGPUDevices(ctx, &metadata)
	})
	if releaseErr != nil {
		return errors.Join(stopErr, releaseErr)
	}
	snapshotCleanupErr := m.resetStoppedInstance(&metadata)
	if err := timer.Time(stopCommitPhase, func() error {
		return m.PersistState(&metadata, microvm.StateStopped)
	}); err != nil {
		return errors.Join(stopErr, snapshotCleanupErr, fmt.Errorf("persist stopped instance state: %w", err))
	}
	m.logger.InfoContext(ctx, "microVM instance stopped", append([]any{
		"instance_id", metadata.ID,
		"quiesced", quiesced,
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
	if options.GracePeriod < 0 {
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
	if err := validateRequestedTransition(transitionStop, metadata.State); err != nil {
		return instancestore.Record{}, false, err
	}
	if metadata.State == microvm.StateStopped {
		return metadata, false, nil
	}
	if err := ensureInstanceNotLinked(metadata, "stop"); err != nil {
		return instancestore.Record{}, false, microvm.Errorf(microvm.CodeInvalidRequest, operationStop, "%w", err)
	}
	return metadata, true, nil
}

func (m *Manager) haltInstanceVMM(
	ctx context.Context,
	metadata *instancestore.Record,
	runtimeState microvm.State,
	options microvm.StopRequest,
	timer *vm.PhaseTimer,
) (bool, error, error) {
	instance := m.launcher.VM(vmSpec(*metadata))
	process := instance.Process(ctx)
	quiesced := !options.Force && process.Running()
	if err := timer.Time(stopQuiescePhase, func() error {
		return m.quiesceBeforeStop(ctx, *metadata, runtimeState, options, quiesced)
	}); err != nil {
		return false, nil, m.revertFailedStop(ctx, instance, metadata, runtimeState, err)
	}
	stopErr := timer.Time(stopVMMPhase, func() error {
		if quiesced {
			return instance.Kill(ctx, process)
		}
		return instance.Stop(ctx, options)
	})
	if stopErr == nil || !instance.Running(ctx) {
		return quiesced, stopErr, nil
	}
	if errors.Is(stopErr, cloudhypervisor.ErrExitPending) {
		return quiesced, nil, stopErr
	}
	if !quiesced {
		return quiesced, nil, m.revertFailedStop(ctx, instance, metadata, runtimeState, stopErr)
	}
	resumeErr := m.resumeGuestAfterSnapshot(context.WithoutCancel(ctx), *metadata)
	revertErr := m.PersistState(metadata, microvm.StateStarted)
	if resumeErr == nil && revertErr == nil && runtimeState == microvm.StatePaused {
		revertErr = m.pauseLocked(context.WithoutCancel(ctx), metadata.ID)
	}
	return quiesced, nil, errors.Join(
		stopErr,
		annotate("resume guest after failed stop", resumeErr),
		annotate("restore the instance state after a failed stop", revertErr),
	)
}

func (m *Manager) revertFailedStop(
	ctx context.Context,
	instance *vm.VM,
	metadata *instancestore.Record,
	runtimeState microvm.State,
	cause error,
) error {
	if !instance.Running(ctx) {
		return cause
	}
	return errors.Join(cause, annotate(
		"restore the instance state after a failed stop",
		m.PersistState(metadata, runtimeState),
	))
}

func (m *Manager) quiesceBeforeStop(
	ctx context.Context,
	metadata instancestore.Record,
	runtimeState microvm.State,
	options microvm.StopRequest,
	graceful bool,
) error {
	if options.Force {
		m.volumes.FlushBestEffort(ctx, m.volumeInstance(metadata), runtimeState, operationForceStopVolumes)
		return nil
	}
	if !graceful {
		return nil
	}
	resumed := false
	if runtimeState != microvm.StateStarted {
		var err error
		if resumed, err = m.launcher.VM(vmSpec(metadata)).ResumeIfPaused(ctx); err != nil {
			return fmt.Errorf("resume the VM before quiesce: %w", err)
		}
	}
	if err := m.prepareGuestForSnapshot(ctx, metadata); err != nil {
		quiesceErr := fmt.Errorf("quiesce guest filesystem before stop: %w", err)
		if resumed {
			return errors.Join(quiesceErr, annotate("pause the VM again after a failed quiesce", m.launcher.VM(vmSpec(metadata)).Pause(context.WithoutCancel(ctx))))
		}
		return quiesceErr
	}
	return nil
}

func (m *Manager) resetStoppedInstance(metadata *instancestore.Record) error {
	if metadata.RestartPolicy != nil {
		metadata.RestartStatus = microvm.RestartStatus{BlockedReason: microvm.RestartBlockedManualStop}
	}
	now := time.Now().UTC()
	metadata.PID = 0
	metadata.StoppedAt = &now
	metadata.SnapshotIdentityQuiesced = false
	metadata.RestoreIdentityPending = false
	metadata.SnapshotControlAuthToken = ""
	metadata.RestoreControlAuthToken = ""
	metadata.ExitMessage = ""
	return m.snapshots.DiscardLatest(metadata.ID)
}
