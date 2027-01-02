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
	"maps"
	"os"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/forks"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/rollback"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/snapshots"
)

type forkSourceRestorer struct {
	restore func() error
}

func (restorer *forkSourceRestorer) run() error {
	if restorer.restore == nil {
		return nil
	}
	restore := restorer.restore
	restorer.restore = nil
	return restore()
}

func (m *Manager) Fork(ctx context.Context, instanceID string, request microvm.ForkRequest) (string, error) {
	return m.forkWithOptions(ctx, instanceID, request, forks.Options{})
}

func (m *Manager) forkWithOptions(ctx context.Context, instanceID string, request microvm.ForkRequest, options forks.Options) (string, error) {
	if err := microvm.RequireFeature(m.features.Fork, forks.Operation, "forking a microVM from its memory snapshot"); err != nil {
		return "", err
	}
	if uuid.Validate(instanceID) != nil || uuid.Validate(request.ID) != nil {
		return "", microvm.Errorf(microvm.CodeInvalidRequest, forks.Operation, "source and fork instance ids must be UUIDs")
	}
	if request.AssignmentGeneration < 1 {
		return "", microvm.Errorf(microvm.CodeInvalidRequest, forks.Operation, "fork assignment generation must be positive")
	}
	guard, err := m.lockForkMutation(ctx, instanceID, request.ID)
	if err != nil {
		return "", fmt.Errorf("acquire fork lifecycle locks: %w", err)
	}
	defer guard.Release()
	return m.forkLocked(ctx, instanceID, request, options)
}

func (m *Manager) forkLocked(ctx context.Context, instanceID string, request microvm.ForkRequest, options forks.Options) (forkID string, returnErr error) {
	source, err := m.readInstance(instanceID)
	if err != nil {
		return "", err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionFork, source.State); err != nil {
		return "", err
	}
	if err := forks.Validate(instanceID, source); err != nil {
		return "", err
	}
	if _, err := os.Stat(m.paths.InstanceDir(request.ID)); err == nil {
		return m.reconcileExistingFork(ctx, instanceID, request)
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", fmt.Errorf("check fork target instance: %w", err)
	}
	reservation, err := m.forks.Reserve(ctx, admissionInstance(source), request, options)
	if err != nil {
		return "", err
	}
	defer reservation.Finish()
	transaction := rollback.NewTransaction()
	defer func() {
		if rollbackErr := transaction.Rollback(ctx); rollbackErr != nil {
			returnErr = errors.Join(returnErr, rollbackErr)
		}
	}()
	fastFork, restoreSource, err := m.prepareFastForkSource(ctx, source)
	if err != nil {
		return "", err
	}
	restorer := &forkSourceRestorer{restore: restoreSource}
	defer func() {
		returnErr = errors.Join(returnErr, restorer.run())
	}()
	if err := m.materializeForkTarget(ctx, transaction, source, request.ID, fastFork, options); err != nil {
		return "", err
	}
	if err := restorer.run(); err != nil {
		return "", err
	}
	forked, err := m.composeFork(ctx, transaction, source, request, fastFork)
	if err != nil {
		return "", err
	}
	if err := instancestore.Write(m.paths, forked); err != nil {
		return "", err
	}
	transaction.Commit()
	reservation.Finish()
	return m.startFork(ctx, request)
}

func (m *Manager) prepareFastForkSource(ctx context.Context, source instancestore.Record) (bool, func() error, error) {
	switch source.State {
	case microvm.StateStarted:
		return m.snapshotRunningForkSource(ctx, source)
	case microvm.StateStandby:
		ready, err := m.forks.StandbySnapshotReady(source)
		return ready, nil, err
	default:
		return false, nil, nil
	}
}

func (m *Manager) snapshotRunningForkSource(ctx context.Context, source instancestore.Record) (bool, func() error, error) {
	if source.GPUQuota > 0 {
		return false, nil, microvm.Errorf(microvm.CodeUnsupported, forks.Operation, "live GPU instance forks are not supported")
	}
	if err := m.quiesceGuestForSnapshot(ctx, &source, forks.Operation); err != nil {
		return false, nil, err
	}
	if err := m.launcher.VM(records.VMSpec(source)).Pause(ctx); err != nil {
		return false, nil, errors.Join(err, annotate("resume source after fork pause failure", m.resumeSnapshotSource(context.WithoutCancel(ctx), &source)))
	}
	if err := m.persistSnapshotPause(&source); err != nil {
		return false, nil, errors.Join(err, annotate("resume source after fork pause persistence failure", m.resumeSnapshotSource(context.WithoutCancel(ctx), &source)))
	}
	stagedDir, err := m.stageSnapshot(ctx, &source)
	if err != nil {
		return false, nil, fmt.Errorf("snapshot running fork source: %w", err)
	}
	return true, func() error {
		resumeErr := m.resumeSnapshotSource(context.WithoutCancel(ctx), &source)
		removeErr := os.RemoveAll(stagedDir)
		return errors.Join(
			annotate("resume source after fork", resumeErr),
			annotate("remove unclaimed source fork snapshot", removeErr),
		)
	}, nil
}

func (m *Manager) materializeForkTarget(ctx context.Context, transaction *rollback.Transaction,
	source instancestore.Record,
	forkID string,
	fastFork bool,
	options forks.Options,
) error {
	targetDir := m.paths.InstanceDir(forkID)
	if err := m.forks.Materialize(ctx, source, forkID, fastFork, options); err != nil {
		return errors.Join(
			fmt.Errorf("materialize instance fork source: %w", err),
			annotate("remove partial fork target", os.RemoveAll(targetDir)),
		)
	}
	return transaction.Defer("fork target directory", func(context.Context) error {
		return os.RemoveAll(targetDir)
	})
}

func (m *Manager) composeFork(
	ctx context.Context,
	transaction *rollback.Transaction,
	source instancestore.Record,
	request microvm.ForkRequest,
	fastFork bool,
) (instancestore.Record, error) {
	forked, err := m.newForkInstance(source, request)
	if err != nil {
		return instancestore.Record{}, err
	}
	if fastFork {
		if err := m.attachForkNetwork(ctx, transaction, &forked); err != nil {
			return instancestore.Record{}, err
		}
	}
	if err := m.writeForkConfigDrive(source, forked); err != nil {
		return instancestore.Record{}, err
	}
	if fastFork {
		if err := m.applyForkSnapshot(ctx, source, &forked); err != nil {
			return instancestore.Record{}, err
		}
	}
	return forked, nil
}

func (m *Manager) newForkInstance(source instancestore.Record, request microvm.ForkRequest) (instancestore.Record, error) {
	forked, err := m.forks.NewRecord(source, request)
	if err != nil {
		return instancestore.Record{}, err
	}
	if err := records.InitializeIdentity(&forked); err != nil {
		return instancestore.Record{}, fmt.Errorf("initialize fork instance identity: %w", err)
	}
	forked.NetworkEnabled = instanceNetworkEnabled(source)
	clearNetworkIdentity(&forked)
	return forked, nil
}

func (m *Manager) writeForkConfigDrive(source, forked instancestore.Record) error {
	if source.TemplateSeed {
		return nil
	}
	if err := m.writeInstanceConfigDrive(records.VMSpec(forked), source); err != nil {
		return fmt.Errorf("write fork config drive: %w", err)
	}
	return nil
}

func (m *Manager) attachForkNetwork(ctx context.Context, transaction *rollback.Transaction, forked *instancestore.Record) error {
	allocated, err := m.attachInstanceNetwork(ctx, forked)
	if err != nil {
		return fmt.Errorf("attach fork network: %w", err)
	}
	if !allocated {
		return nil
	}
	return transaction.Defer("fork target network", func(rollbackCtx context.Context) error {
		return m.releaseNetwork(rollbackCtx, *forked)
	})
}

func (m *Manager) applyForkSnapshot(ctx context.Context, source instancestore.Record, forked *instancestore.Record) error {
	if err := m.forks.PrepareSnapshot(ctx, source.ID, records.VMSpec(*forked), records.RecordedAssets(*forked)); err != nil {
		return fmt.Errorf("prepare fork snapshot: %w", err)
	}
	if err := snapshots.ClaimDirectory(forked, m.paths.InstanceLatestSnapshot(forked.ID)); err != nil {
		return err
	}
	forked.State = microvm.StateStandby
	forked.SnapshotIdentityQuiesced = true
	forked.RestoreIdentityPending = true
	forked.RestoreControlAuthToken = source.ControlAuthToken
	forked.SnapshotControlAuthToken = source.ControlAuthToken
	return nil
}

func (m *Manager) startFork(ctx context.Context, request microvm.ForkRequest) (string, error) {
	if !request.Start {
		return request.ID, nil
	}
	if err := m.startLocked(ctx, request.ID, microvm.StartRequest{SecretEnv: maps.Clone(request.SecretEnv)}); err != nil {
		cleanupErr := m.destroyLocked(context.WithoutCancel(ctx), request.ID)
		return "", errors.Join(err, annotate("clean up fork after start failure", cleanupErr))
	}
	return request.ID, nil
}

func (m *Manager) reconcileExistingFork(ctx context.Context, sourceInstanceID string, request microvm.ForkRequest) (string, error) {
	target, err := m.readInstance(request.ID)
	if err != nil {
		return "", fmt.Errorf("inspect existing fork target: %w", err)
	}
	if target.ForkSourceInstanceID != sourceInstanceID {
		return "", microvm.Errorf(microvm.CodeForkTargetConflict, forks.Operation, "fork target belongs to a different source")
	}
	if err := m.admitAssignmentGeneration(&target, request.AssignmentGeneration); err != nil {
		return "", err
	}
	if request.Start {
		if target.State == microvm.StateStarted && m.launcher.VM(records.VMSpec(target)).Running(ctx) {
			return request.ID, nil
		}
		if target.State == microvm.StateStopped {
			if err := m.startLocked(ctx, request.ID, microvm.StartRequest{SecretEnv: maps.Clone(request.SecretEnv)}); err != nil {
				return "", err
			}
			return request.ID, nil
		}
		return "", microvm.Errorf(
			microvm.CodeForkTargetIncomplete,
			forks.Operation,
			"fork target cannot complete its requested start",
		)
	}
	if target.State != microvm.StateStopped {
		return "", microvm.Errorf(
			microvm.CodeInvalidState,
			forks.Operation,
			"fork target does not match the requested stopped state",
		)
	}
	return request.ID, nil
}
