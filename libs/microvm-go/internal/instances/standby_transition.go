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
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/snapshots"
)

func (m *Manager) Standby(ctx context.Context, instanceID string) error {
	if err := microvm.RequireFeature(m.features.Snapshot, snapshots.OperationStandby, "memory snapshots for standby"); err != nil {
		return err
	}
	defer m.admission.RequestSample()
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.standbyLocked(ctx, instanceID)
}

func (m *Manager) standbyLocked(ctx context.Context, instanceID string) error {
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionStandby, metadata.State); err != nil {
		return err
	}
	if metadata.State == microvm.StateStandby {
		return nil
	}
	if err := m.validateStandbySource(ctx, metadata); err != nil {
		return err
	}
	if err := m.snapshots.PreflightDisk(metadata); err != nil {
		return err
	}
	reservationResources := admissionInstance(metadata).Active()
	reservationResources.DiskGiB += metadata.MemoryQuota
	reservation, err := m.admission.Reserve(ctx, instanceID, reservationResources)
	if err != nil {
		return err
	}
	defer reservation.Finish()
	if err := m.pauseForStandby(ctx, &metadata); err != nil {
		return err
	}
	if err := m.snapshotAndStopForStandby(ctx, instanceID, &metadata); err != nil {
		return err
	}
	m.releaseStandbyNetwork(ctx, &metadata)
	now := time.Now().UTC()
	metadata.PID = 0
	metadata.StoppedAt = &now
	return m.PersistState(&metadata, microvm.StateStandby)
}

func (m *Manager) validateStandbySource(ctx context.Context, metadata instancestore.Record) error {
	if err := snapshots.CheckMemoryPolicy(metadata); err != nil {
		return err
	}
	if metadata.GPUQuota > 0 {
		return microvm.Errorf(microvm.CodeUnsupported, snapshots.OperationStandby, "standby snapshots are not supported for GPU instances")
	}
	if metadata.State != microvm.StateStarted || !m.launcher.VM(records.VMSpec(metadata)).Running(ctx) {
		return microvm.Errorf(microvm.CodeInvalidState, snapshots.OperationStandby, "instance must be running before it can enter standby")
	}
	return nil
}

func (m *Manager) pauseForStandby(ctx context.Context, metadata *instancestore.Record) error {
	if err := m.quiesceGuestForSnapshot(ctx, metadata, snapshots.OperationStandby); err != nil {
		return err
	}
	if err := m.launcher.VM(records.VMSpec(*metadata)).Pause(ctx); err != nil {
		return errors.Join(err, annotate("resume instance after standby pause failure", m.resumeSnapshotSource(context.WithoutCancel(ctx), metadata)))
	}
	if err := m.persistSnapshotPause(metadata); err != nil {
		return errors.Join(err, annotate("resume instance after standby pause persistence failure", m.resumeSnapshotSource(context.WithoutCancel(ctx), metadata)))
	}
	return nil
}

func (m *Manager) snapshotAndStopForStandby(ctx context.Context, instanceID string, metadata *instancestore.Record) error {
	stagedDir, err := m.stageSnapshot(ctx, metadata)
	if err != nil {
		return err
	}
	if err := m.claimStandbySnapshot(metadata, stagedDir); err != nil {
		return m.abandonStandbySnapshot(ctx, metadata, stagedDir, err)
	}
	if err := m.snapshots.DiscardLatest(instanceID); err != nil {
		return m.abandonStandbySnapshot(ctx, metadata, stagedDir, err)
	}
	if err := m.launcher.VM(records.VMSpec(*metadata)).Stop(ctx, microvm.StopRequest{}); err != nil {
		return m.abandonStandbySnapshot(ctx, metadata, stagedDir, err)
	}
	return m.snapshots.Promote(instanceID)
}

func (m *Manager) abandonStandbySnapshot(ctx context.Context, metadata *instancestore.Record, stagedDir string, cause error) error {
	metadata.OwnSnapshot = nil
	return errors.Join(
		cause,
		annotate("release the unpromoted standby snapshot", m.PersistState(metadata, metadata.State)),
		annotate("discard the unpromoted standby snapshot", os.RemoveAll(stagedDir)),
		annotate("resume instance after standby failure", m.resumeSnapshotSource(context.WithoutCancel(ctx), metadata)),
	)
}

func (m *Manager) claimStandbySnapshot(metadata *instancestore.Record, stagedDir string) error {
	if err := snapshots.ClaimDirectory(metadata, stagedDir); err != nil {
		return err
	}
	if err := m.PersistState(metadata, metadata.State); err != nil {
		return fmt.Errorf("persist the standby snapshot ownership: %w", err)
	}
	return nil
}

func (m *Manager) stageSnapshot(ctx context.Context, metadata *instancestore.Record) (string, error) {
	stagedDir := m.paths.InstanceStagedSnapshot(metadata.ID)
	if err := os.RemoveAll(stagedDir); err != nil {
		resumeErr := m.resumeSnapshotSource(context.WithoutCancel(ctx), metadata)
		return "", errors.Join(fmt.Errorf("clear the staged snapshot: %w", err), annotate("resume instance after snapshot cleanup failure", resumeErr))
	}
	oomWatch := m.watchVMMOOM(ctx, *metadata)
	instance := m.launcher.VM(records.VMSpec(*metadata))
	if err := instance.Snapshot(ctx, stagedDir); err != nil {
		if !instance.Running(ctx) {
			return "", m.recoverLostSnapshotSource(ctx, metadata, stagedDir, oomWatch, err)
		}
		resumeErr := m.resumeSnapshotSource(context.WithoutCancel(ctx), metadata)
		return "", errors.Join(
			err,
			annotate("discard the partial snapshot", os.RemoveAll(stagedDir)),
			annotate("resume instance after snapshot failure", resumeErr),
		)
	}
	metadata.SnapshotVMMVersion = metadata.VMMVersion
	if err := fileio.SyncTree(stagedDir); err != nil {
		resumeErr := m.resumeSnapshotSource(context.WithoutCancel(ctx), metadata)
		return "", errors.Join(
			fmt.Errorf("sync the staged snapshot: %w", err),
			annotate("discard the unsynced snapshot", os.RemoveAll(stagedDir)),
			annotate("resume instance after snapshot sync failure", resumeErr),
		)
	}
	return stagedDir, nil
}

func (m *Manager) watchVMMOOM(ctx context.Context, metadata instancestore.Record) scopes.OOMWatch {
	watch, err := scopes.WatchOOM(m.launcher.VM(records.VMSpec(metadata)).Process(ctx).PID)
	if err != nil {
		m.logger.WarnContext(ctx, "could not watch the VMM memory cgroup during the snapshot", "instance_id", metadata.ID, "error", err)
	}
	return watch
}

func (m *Manager) recoverLostSnapshotSource(
	ctx context.Context,
	metadata *instancestore.Record,
	snapshotDir string,
	oomWatch scopes.OOMWatch,
	cause error,
) error {
	reason := snapshots.LostSourceReason(oomWatch)
	discardErr := os.RemoveAll(snapshotDir)
	metadata.Termination = microvm.CrashedTermination(reason, time.Now())
	recovered, recoverErr := m.reconcileExitedProcess(context.WithoutCancel(ctx), *metadata, microvm.StatePaused)
	*metadata = recovered
	return errors.Join(
		microvm.Errorf(microvm.CodeVMMExitedDuringSnapshot, snapshots.OperationStandby, "%s: %w", reason, cause),
		annotate("discard the partial standby snapshot", discardErr),
		annotate("record the stopped instance after its VMM exited", recoverErr),
	)
}

func (m *Manager) releaseStandbyNetwork(ctx context.Context, metadata *instancestore.Record) {
	if !instanceHasNetwork(*metadata) {
		return
	}
	if err := m.releaseMeteredNetwork(ctx, metadata); err != nil {
		m.logger.WarnContext(ctx, "could not release standby network allocation", "instance_id", metadata.ID, "error", err)
		return
	}
	clearNetworkIdentity(metadata)
}
