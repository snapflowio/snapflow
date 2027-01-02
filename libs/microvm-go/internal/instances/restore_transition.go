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
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/templates"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/guestmemory"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

type restoreAttempt struct {
	metadata              instancestore.Record
	kind                  snapshots.RestoreKind
	snapshotDir           string
	process               vmm.Process
	memoryMode            guestmemory.Mode
	allocatedNetwork      bool
	initializationStarted bool
}

type restoreTimings struct {
	startedAt       time.Time
	networkReadyAt  time.Time
	specReadyAt     time.Time
	vmmRestoredAt   time.Time
	vmmResumedAt    time.Time
	guestRestoredAt time.Time
	guest           vm.RestoredGuestTimings
}

func (m *Manager) restoreLocked(ctx context.Context, instanceID string, startOptions microvm.StartRequest) error {
	if err := microvm.RequireFeature(m.features.Restore, snapshots.OperationRestore, "restoring a microVM from its memory snapshot"); err != nil {
		return err
	}
	timings := restoreTimings{startedAt: time.Now()}
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionRestore, metadata.State); err != nil {
		return err
	}
	if metadata.State == microvm.StateStarted {
		return nil
	}
	if err := m.validateStandbyRestore(ctx, metadata); err != nil {
		return err
	}
	kind := snapshots.RestoreKindOf(metadata)
	if err := m.snapshots.GateWriter(ctx, &metadata, kind); err != nil {
		if kind == snapshots.RestoreKindTemplate {
			return templates.Unavailable(err)
		}
		return err
	}
	reservation, err := m.admission.Reserve(ctx, instanceID, admissionInstance(metadata).Active())
	if err != nil {
		return err
	}
	defer reservation.Finish()
	attempt := &restoreAttempt{
		metadata:              metadata,
		kind:                  kind,
		snapshotDir:           m.paths.InstanceLatestSnapshot(instanceID),
		initializationStarted: metadata.WorkloadInitialized,
	}
	if err := m.snapshots.ValidateStandby(attempt.metadata, attempt.snapshotDir); err != nil {
		return err
	}
	stopPrefetch := m.prefetchRestoredMemory(ctx, attempt)
	if err := m.beginRestore(ctx, attempt); err != nil {
		stopPrefetch()
		return err
	}
	timings.networkReadyAt = time.Now()
	if err := m.runRestore(ctx, attempt, startOptions, &timings); err != nil {
		stopPrefetch()
		return m.failRestore(ctx, attempt, err)
	}
	if attempt.metadata.State == microvm.StateStopped {
		stopPrefetch()
		return nil
	}
	m.logRestoreReady(ctx, attempt, timings)
	if attempt.memoryMode == guestmemory.CopyOnWrite {
		m.recordMemoryWorkingSet(ctx, instanceID, attempt.process)
	}
	return nil
}

func (m *Manager) restoreOrColdBootLocked(ctx context.Context, instanceID string, options microvm.StartRequest) error {
	err := m.restoreLocked(ctx, instanceID, options)
	var retired *snapshots.StandbyRetiredError
	if !errors.As(err, &retired) {
		return err
	}
	return m.startLocked(ctx, instanceID, options)
}

func (m *Manager) prefetchRestoredMemory(ctx context.Context, attempt *restoreAttempt) context.CancelFunc {
	if attempt.kind == snapshots.RestoreKindTemplate {
		return func() {}
	}
	return m.startMemoryPrefetch(ctx, attempt.metadata.ID, attempt.snapshotDir)
}

func (m *Manager) validateStandbyRestore(ctx context.Context, metadata instancestore.Record) error {
	if metadata.State != microvm.StateStandby {
		return microvm.Errorf(microvm.CodeInvalidState, snapshots.OperationRestore, "instance must be in standby before it can be restored")
	}
	if err := m.volumes.VerifyAttached(ctx, metadata.ID, records.MountedVolumes(metadata.VolumeAttachments)); err != nil {
		return err
	}
	if err := m.ensurePersistedPlatformBundles(ctx, metadata); err != nil {
		return err
	}
	if metadata.GPUQuota > 0 {
		return microvm.Errorf(microvm.CodeUnsupported, snapshots.OperationRestore, "standby restore is not supported for GPU instances")
	}
	return m.admission.ValidateShape(metadata.ID, admissionInstance(metadata).Active())
}

func (m *Manager) beginRestore(ctx context.Context, attempt *restoreAttempt) error {
	if !attempt.metadata.RestoreIdentityPending {
		identity, err := vmspec.RotateIdentity(attempt.metadata.GuestServices, attempt.metadata.SnapshotControlAuthToken)
		if err != nil {
			return fmt.Errorf("rotate instance restore identity: %w", err)
		}
		records.RecordIdentity(&attempt.metadata, identity)
		attempt.metadata.RestoreIdentityPending = true
	}
	allocatedNetwork, err := m.attachInstanceNetwork(ctx, &attempt.metadata)
	if err != nil {
		return fmt.Errorf("attach standby restore network: %w", err)
	}
	attempt.allocatedNetwork = allocatedNetwork
	if err := m.PersistState(&attempt.metadata, microvm.StateRestoring); err != nil {
		persistErr := fmt.Errorf("persist instance restore intent: %w", err)
		if !allocatedNetwork {
			return persistErr
		}
		releaseErr := m.releaseNetwork(context.WithoutCancel(ctx), attempt.metadata)
		return errors.Join(persistErr, annotate("release uncommitted standby restore network", releaseErr))
	}
	return nil
}

func (m *Manager) runRestore(
	ctx context.Context,
	attempt *restoreAttempt,
	startOptions microvm.StartRequest,
	timings *restoreTimings,
) error {
	if err := m.launchRestore(ctx, attempt, timings); err != nil {
		return err
	}
	return m.resumeRestored(ctx, attempt, startOptions, timings)
}

func (m *Manager) launchRestore(ctx context.Context, attempt *restoreAttempt, timings *restoreTimings) error {
	spec, err := m.launcher.HypervisorConfig(ctx, records.VMSpec(attempt.metadata), records.RecordedAssets(attempt.metadata))
	if err != nil {
		return err
	}
	timings.specReadyAt = time.Now()
	if err := m.snapshots.PrepareRestoreSockets(ctx, spec); err != nil {
		return err
	}
	restored, err := m.launcher.Restore(ctx, spec, attempt.snapshotDir)
	if err != nil {
		return snapshots.RestoreFailure(microvm.CodeRestoreFailed, err)
	}
	attempt.process, attempt.memoryMode = restored.Process, restored.Memory
	attempt.metadata.HypervisorBin = spec.Binary
	timings.vmmRestoredAt = time.Now()
	return m.snapshots.ReleaseRestored(&attempt.metadata)
}

func (m *Manager) restoredVMMDiagnostics(metadata instancestore.Record) vmm.Config {
	return vmm.Config{ID: metadata.ID, VMMLogPath: m.paths.InstanceVMMLog(metadata.ID)}
}

func (m *Manager) resumeRestored(
	ctx context.Context,
	attempt *restoreAttempt,
	startOptions microvm.StartRequest,
	timings *restoreTimings,
) error {
	spec := m.restoredVMMDiagnostics(attempt.metadata)
	if err := m.markBootConsole(&attempt.metadata); err != nil {
		return err
	}
	if err := m.launcher.VM(records.VMSpec(attempt.metadata)).Resume(ctx); err != nil {
		return m.snapshots.ResumeFailure(ctx, spec, attempt.process, err)
	}
	timings.vmmResumedAt = time.Now()
	initialization, err := vm.RestoreInitialization(records.VMSpec(attempt.metadata), startOptions)
	if err != nil {
		return snapshots.RestoreFailure(microvm.CodeRestoreGuestNotReady, err)
	}
	guestClient, err := m.restoreGuest(ctx, &attempt.metadata, attempt.process, initialization)
	attempt.initializationStarted = attempt.initializationStarted || (initialization != nil && vm.RestoreReachedWorkload(err))
	if err != nil {
		return m.failRestoredGuest(ctx, attempt, err)
	}
	defer guestClient.Close()
	timings.guestRestoredAt = time.Now()
	if timings.guest, err = m.launcher.VM(records.VMSpec(attempt.metadata)).CompleteRestore(ctx, attempt.process, guestClient); err != nil {
		return m.failRestoredGuest(ctx, attempt, err)
	}
	committed := attempt.metadata
	committed.RestoreIdentityPending = false
	committed.SnapshotIdentityQuiesced = false
	committed.SnapshotControlAuthToken = ""
	committed.SnapshotVMMVersion = ""
	if err := m.commitStarted(ctx, &committed, attempt.process); err != nil {
		return err
	}
	attempt.metadata = committed
	if attempt.kind != snapshots.RestoreKindTemplate {
		m.launcher.VM(records.VMSpec(committed)).ResumeWorkloadSave(ctx)
	}
	return nil
}

func (m *Manager) failRestore(ctx context.Context, attempt *restoreAttempt, cause error) error {
	cleanupCtx := context.WithoutCancel(ctx)
	if cleanupErr := m.snapshots.CleanupFailedRestore(cleanupCtx, &attempt.metadata, attempt.process); cleanupErr != nil {
		attempt.metadata.PID = 0
		if attempt.process.Running() {
			attempt.metadata.PID = attempt.process.PID
		}
		persistErr := m.PersistState(&attempt.metadata, microvm.StateError)
		return errors.Join(cause, cleanupErr, annotate("persist instance with incomplete restore cleanup", persistErr))
	}
	if attempt.allocatedNetwork {
		releaseErr := m.releaseNetwork(cleanupCtx, attempt.metadata)
		cause = errors.Join(cause, annotate("release failed standby restore network", releaseErr))
		clearNetworkIdentity(&attempt.metadata)
		attempt.allocatedNetwork = false
	}
	attempt.metadata.PID = 0
	nextState := microvm.StateStandby
	if !m.snapshots.OwnsLatest(attempt.metadata) {
		nextState = microvm.StateError
		cause = errors.Join(cause, annotate("discard the snapshot the resumed guest moved past", m.snapshots.Forget(&attempt.metadata)))
	}
	persistErr := m.PersistState(&attempt.metadata, nextState)
	failure := errors.Join(cause, annotate("persist failed instance restore", persistErr))
	if attempt.kind == snapshots.RestoreKindTemplate && !attempt.initializationStarted {
		return templates.Unavailable(failure)
	}
	return failure
}

func (m *Manager) logRestoreReady(ctx context.Context, attempt *restoreAttempt, timings restoreTimings) {
	m.logger.InfoContext(ctx,
		"microVM snapshot restore ready",
		"instance_id", attempt.metadata.ID,
		"restore_kind", attempt.kind,
		"restore_memory_mode", attempt.memoryMode,
		"total_ms", time.Since(timings.startedAt).Milliseconds(),
		"network_ms", timings.networkReadyAt.Sub(timings.startedAt).Milliseconds(),
		"spec_ms", timings.specReadyAt.Sub(timings.networkReadyAt).Milliseconds(),
		"vmm_restore_ms", timings.vmmRestoredAt.Sub(timings.specReadyAt).Milliseconds(),
		"vmm_resume_ms", timings.vmmResumedAt.Sub(timings.vmmRestoredAt).Milliseconds(),
		"guest_restore_ms", timings.guestRestoredAt.Sub(timings.vmmResumedAt).Milliseconds(),
		"guest_services_ms", timings.guest.ServicesReadyAt.Sub(timings.guestRestoredAt).Milliseconds(),
		"workload_ready_ms", timings.guest.WorkloadReadyAt.Sub(timings.guest.ServicesReadyAt).Milliseconds(),
		"commit_ms", time.Since(timings.guest.WorkloadReadyAt).Milliseconds(),
	)
}

func (m *Manager) restoreGuest(
	ctx context.Context,
	metadata *instancestore.Record,
	process vmm.Process,
	initialization *microvm.WorkloadInitialization,
) (*controlclient.Client, error) {
	restored, err := m.launcher.VM(records.VMSpec(*metadata)).RestoreGuest(ctx, process, initialization)
	if err != nil {
		return nil, err
	}
	if len(volumes.WritableMountPaths(records.MountedVolumes(metadata.VolumeAttachments))) > 0 {
		m.volumes.WarnThaw(ctx, metadata.ID, snapshots.OperationRestore, volumes.ThawAfterSnapshot(ctx, restored))
	}
	metadata.RestoreControlAuthToken = ""
	metadata.WorkloadInitialized = metadata.WorkloadInitialized || initialization != nil
	return restored, nil
}
