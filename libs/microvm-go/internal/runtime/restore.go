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
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/atomicfile"
	mvmerrors "github.com/snapflowio/microvm-go/internal/errors"
	"github.com/snapflowio/microvm-go/internal/lifecycle"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/types"
)

type restoreAttempt struct {
	metadata              state.InstanceMetadata
	kind                  restoreKind
	snapshotDir           string
	process               hypervisor.Process
	memoryMode            restoredMemoryMode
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
	guest           restoredGuestTimings
}

func (b *Backend) restoreLocked(ctx context.Context, instanceID string, startOptions types.StartOptions) error {
	timings := restoreTimings{startedAt: time.Now()}
	metadata, err := b.readInstance(instanceID)
	if err != nil {
		return err
	}
	if err := validateRequestedTransition(lifecycle.OperationRestore, metadata.State); err != nil {
		return err
	}
	if metadata.State == types.RuntimeStateStarted {
		return nil
	}
	if err := b.validateStandbyRestore(ctx, metadata); err != nil {
		return err
	}
	kind := instanceRestoreKind(metadata)
	if err := b.gateSnapshotWriter(ctx, &metadata, kind); err != nil {
		return err
	}
	restoreResources := activeInstanceResources(metadata)
	if instanceNetworkEnabled(metadata) && !instanceHasNetwork(metadata) {
		restoreResources.NetworkSlots = 1
	}
	reservation, err := b.reserveResources(ctx, instanceID, restoreResources)
	if err != nil {
		return err
	}
	defer reservation.Finish()
	attempt := &restoreAttempt{
		metadata:              metadata,
		kind:                  kind,
		snapshotDir:           b.paths.InstanceLatestSnapshot(instanceID),
		initializationStarted: metadata.WorkloadInitialized,
	}
	if err := b.validateStandbySnapshot(attempt.metadata, attempt.snapshotDir); err != nil {
		return err
	}
	stopPrefetch := b.prefetchRestoredMemory(ctx, attempt)
	if err := b.beginRestore(ctx, attempt); err != nil {
		stopPrefetch()
		return err
	}
	timings.networkReadyAt = time.Now()
	if err := b.runRestore(ctx, attempt, startOptions, &timings); err != nil {
		stopPrefetch()
		return b.failRestore(ctx, attempt, err)
	}
	logRestoreReady(ctx, attempt, timings)
	if attempt.memoryMode == restoredMemoryCopyOnWrite {
		b.recordMemoryWorkingSet(ctx, instanceID, attempt.process)
	}
	return nil
}

func (b *Backend) prefetchRestoredMemory(ctx context.Context, attempt *restoreAttempt) context.CancelFunc {
	if attempt.kind == restoreKindTemplate {
		return func() {}
	}
	return b.startMemoryPrefetch(ctx, attempt.metadata.ID, attempt.snapshotDir)
}

func (b *Backend) validateStandbyRestore(ctx context.Context, metadata state.InstanceMetadata) error {
	if metadata.State != types.RuntimeStateStandby {
		return stateConflict("instance must be in standby before it can be restored", "MICROVM_RESTORE_REQUIRES_STANDBY_STATE")
	}
	if err := b.ensurePersistedPlatformBundles(ctx, metadata); err != nil {
		return err
	}
	if metadata.GPUQuota > 0 {
		return stateConflict("standby restore is not supported for GPU instances", "MICROVM_GPU_RESTORE_UNSUPPORTED")
	}
	return b.validateResourceShape(activeInstanceResources(metadata))
}

func (b *Backend) validateStandbySnapshot(metadata state.InstanceMetadata, snapshotDir string) error {
	if info, statErr := os.Stat(snapshotDir); statErr != nil || !info.IsDir() {
		return mvmerrors.New(http.StatusConflict, "instance does not have a standby snapshot to restore", "MICROVM_STANDBY_SNAPSHOT_MISSING")
	}
	if !b.ownsLatestSnapshot(metadata) {
		return mvmerrors.New(
			http.StatusConflict,
			"the standby snapshot was not taken of this instance's current state",
			standbySnapshotNotOwnedCode,
		)
	}
	if !metadata.SnapshotIdentityQuiesced || metadata.SnapshotControlAuthToken == "" {
		return mvmerrors.New(
			http.StatusConflict,
			"instance standby snapshot does not contain a restorable guest identity",
			"MICROVM_STANDBY_IDENTITY_MISSING",
		)
	}
	return nil
}

func (b *Backend) beginRestore(ctx context.Context, attempt *restoreAttempt) error {
	if !attempt.metadata.RestoreIdentityPending {
		if err := rotateInstanceIdentity(&attempt.metadata, attempt.metadata.SnapshotControlAuthToken); err != nil {
			return fmt.Errorf("rotate instance restore identity: %w", err)
		}
		attempt.metadata.RestoreIdentityPending = true
	}
	allocatedNetwork, err := b.attachInstanceNetwork(ctx, &attempt.metadata)
	if err != nil {
		return fmt.Errorf("attach standby restore network: %w", err)
	}
	attempt.allocatedNetwork = allocatedNetwork
	if err := b.persistRuntimeState(&attempt.metadata, types.RuntimeStateRestoring); err != nil {
		persistErr := fmt.Errorf("persist instance restore intent: %w", err)
		if !allocatedNetwork {
			return persistErr
		}
		releaseErr := b.releaseNetwork(context.WithoutCancel(ctx), attempt.metadata)
		return errors.Join(persistErr, resourcecleanup.Wrap("release uncommitted standby restore network", releaseErr))
	}
	return nil
}

func (b *Backend) runRestore(
	ctx context.Context,
	attempt *restoreAttempt,
	startOptions types.StartOptions,
	timings *restoreTimings,
) error {
	if err := b.launchRestore(ctx, attempt, timings); err != nil {
		return err
	}
	return b.resumeRestored(ctx, attempt, startOptions, timings)
}

func (b *Backend) launchRestore(ctx context.Context, attempt *restoreAttempt, timings *restoreTimings) error {
	attempt.metadata.VMMSlot = ""
	spec, err := b.buildSpec(ctx, attempt.metadata)
	if err != nil {
		return err
	}
	timings.specReadyAt = time.Now()
	restored, err := b.restoreVM(ctx, spec, attempt.snapshotDir)
	if err != nil {
		return err
	}
	attempt.process, attempt.memoryMode = restored.process, restored.memoryMode
	attempt.metadata.HypervisorBin = spec.HypervisorBin
	timings.vmmRestoredAt = time.Now()
	return b.releaseRestoredSnapshot(&attempt.metadata)
}

func (b *Backend) restoredVMMDiagnostics(metadata state.InstanceMetadata) hypervisor.VM {
	return hypervisor.VM{ID: vmmSlot(metadata), VMMLogPath: b.paths.InstanceVMMLog(metadata.ID)}
}

func (b *Backend) resumeRestored(
	ctx context.Context,
	attempt *restoreAttempt,
	startOptions types.StartOptions,
	timings *restoreTimings,
) error {
	spec := b.restoredVMMDiagnostics(attempt.metadata)
	if err := b.resumeVM(ctx, attempt.metadata); err != nil {
		return classifyPostResumeRestoreFailure(ctx, spec, attempt.process, err)
	}
	timings.vmmResumedAt = time.Now()
	initialization, err := restoreWorkloadInitialization(attempt.metadata, startOptions)
	if err != nil {
		return newRestoreFailure(restoreFailureGuestReadiness, err)
	}
	guestClient, err := b.restoreGuest(ctx, &attempt.metadata, attempt.process, initialization)
	attempt.initializationStarted = attempt.initializationStarted || (initialization != nil && restoreReachedWorkload(err))
	if err != nil {
		return classifyPostResumeRestoreFailure(ctx, spec, attempt.process, err)
	}
	defer guestClient.Close()
	timings.guestRestoredAt = time.Now()
	if timings.guest, err = b.completeRestoredGuest(ctx, &attempt.metadata, attempt.process, guestClient); err != nil {
		return classifyPostResumeRestoreFailure(ctx, spec, attempt.process, err)
	}
	committed := attempt.metadata
	committed.RestoreIdentityPending = false
	committed.SnapshotIdentityQuiesced = false
	committed.SnapshotControlAuthToken = ""
	committed.SnapshotVMMVersion = ""
	if err := b.commitStarted(&committed, attempt.process); err != nil {
		return err
	}
	attempt.metadata = committed
	return nil
}

func (b *Backend) failRestore(ctx context.Context, attempt *restoreAttempt, cause error) error {
	cleanupCtx := context.WithoutCancel(ctx)
	if cleanupErr := b.cleanupFailedRestore(ctx, &attempt.metadata, attempt.process); cleanupErr != nil {
		attempt.metadata.PID = 0
		if attempt.process.Running() {
			attempt.metadata.PID = attempt.process.PID
		}
		persistErr := b.persistRuntimeState(&attempt.metadata, types.RuntimeStateError)
		return errors.Join(cause, cleanupErr, resourcecleanup.Wrap("persist instance with incomplete restore cleanup", persistErr))
	}
	if attempt.allocatedNetwork {
		releaseErr := b.releaseNetwork(cleanupCtx, attempt.metadata)
		cause = errors.Join(cause, resourcecleanup.Wrap("release failed standby restore network", releaseErr))
		clearNetworkIdentity(&attempt.metadata)
		attempt.allocatedNetwork = false
	}
	attempt.metadata.PID = 0
	nextState := types.RuntimeStateStandby
	if !b.ownsLatestSnapshot(attempt.metadata) {
		nextState = types.RuntimeStateError
		cause = errors.Join(cause, resourcecleanup.Wrap("discard the snapshot the resumed guest moved past", b.forgetInstanceSnapshot(&attempt.metadata)))
	}
	persistErr := b.persistRuntimeState(&attempt.metadata, nextState)
	failure := errors.Join(cause, resourcecleanup.Wrap("persist failed instance restore", persistErr))
	if attempt.kind == restoreKindTemplate && !attempt.initializationStarted {
		return templateUnavailable(failure)
	}
	return failure
}

func (b *Backend) releaseRestoredSnapshot(metadata *state.InstanceMetadata) error {
	owned := metadata.OwnSnapshot
	metadata.OwnSnapshot = nil
	if err := b.persistRuntimeState(metadata, types.RuntimeStateRestoring); err != nil {
		metadata.OwnSnapshot = owned
		return fmt.Errorf("release the restored snapshot before the guest resumes: %w", err)
	}
	if err := atomicfile.CommitReplaced(b.paths.InstanceMetadata(metadata.ID)); err != nil {
		return fmt.Errorf("commit the restored snapshot release before the guest resumes: %w", err)
	}
	return nil
}

func logRestoreReady(ctx context.Context, attempt *restoreAttempt, timings restoreTimings) {
	slog.InfoContext(
		ctx,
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
		"guest_services_ms", timings.guest.servicesReadyAt.Sub(timings.guestRestoredAt).Milliseconds(),
		"workload_ready_ms", timings.guest.workloadReadyAt.Sub(timings.guest.servicesReadyAt).Milliseconds(),
		"commit_ms", time.Since(timings.guest.workloadReadyAt).Milliseconds(),
	)
}
