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
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/rollback"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const operationDestroyVolumes = "destroy"

func (m *Manager) MarkReleasing(instanceID string) func() {
	m.admission.BeginRelease(instanceID)
	var unmark sync.Once
	return func() { unmark.Do(func() { m.admission.EndRelease(instanceID) }) }
}

func (m *Manager) Destroy(ctx context.Context, instanceID string) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.destroyLocked(ctx, instanceID)
}

func (m *Manager) destroyLocked(ctx context.Context, instanceID string) error {
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	if errors.Is(err, os.ErrNotExist) {
		if err := m.removeInstanceStateDirectories(instanceID); err != nil {
			return fmt.Errorf("remove orphaned instance state: %w", err)
		}
		return nil
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionDestroy, metadata.State); err != nil {
		return err
	}
	m.admission.BeginRelease(instanceID)
	defer m.admission.EndRelease(instanceID)
	runtimeState := metadata.State
	if err := m.PersistState(&metadata, microvm.StateDestroying); err != nil {
		return fmt.Errorf("persist destroying instance state: %w", err)
	}
	m.volumes.FlushBestEffort(ctx, m.volumeInstance(metadata), runtimeState, operationDestroyVolumes)
	instance := m.launcher.VM(records.VMSpec(metadata))
	stopErr := instance.Kill(ctx, instance.Process(ctx))
	if stopErr != nil && instance.Running(ctx) {
		return fmt.Errorf("stop instance VM before destroy: %w", stopErr)
	}
	m.admission.Set(metadata.ID, admissionInstance(metadata).Stopped())
	cleanupErr := errors.Join(
		annotate("stop instance VM", stopErr),
		annotate("release instance GPU lease", m.releaseGPUDevices(ctx, &metadata)),
		annotate("release instance network", m.releaseNetwork(ctx, metadata)),
		annotate("detach instance volumes", m.volumes.DetachAll(ctx, metadata.ID, records.MountedVolumes(metadata.VolumeAttachments))),
	)
	if cleanupErr != nil {
		return cleanupErr
	}
	now := time.Now().UTC()
	metadata.StoppedAt = &now
	if err := m.PersistState(&metadata, microvm.StateDestroyed); err != nil {
		return fmt.Errorf("persist destroyed instance state: %w", err)
	}
	if err := m.removeInstanceStateDirectories(instanceID); err != nil {
		return fmt.Errorf("remove instance state: %w", err)
	}
	return nil
}

func (m *Manager) Start(ctx context.Context, instanceID string, request microvm.StartRequest) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.startExplicitLocked(ctx, instanceID, request)
}

func (m *Manager) startExplicitLocked(ctx context.Context, instanceID string, request microvm.StartRequest) error {
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	if err := m.admitAssignmentGeneration(&metadata, request.AssignmentGeneration); err != nil {
		return err
	}
	requiresSecretEnv := len(request.SecretEnv) > 0
	coldStart := !bootedRuntimeState(metadata.State)
	if metadata.RestartStatus != (microvm.RestartStatus{}) || (coldStart && metadata.RequiresSecretEnv != requiresSecretEnv) {
		metadata.RestartStatus = microvm.RestartStatus{}
		if coldStart {
			metadata.RequiresSecretEnv = requiresSecretEnv
		}
		if err := m.writeInstance(metadata); err != nil {
			return fmt.Errorf("persist explicit start settings: %w", err)
		}
	}
	return m.startLocked(ctx, instanceID, request)
}

func bootedRuntimeState(runtimeState microvm.State) bool {
	switch runtimeState {
	case microvm.StateStarted, microvm.StatePaused, microvm.StateStandby:
		return true
	default:
		return false
	}
}

func (m *Manager) startLocked(ctx context.Context, instanceID string, request microvm.StartRequest) (returnErr error) {
	startupStartedAt := time.Now()
	metadata, err := m.readStartableInstance(instanceID)
	if err != nil {
		return err
	}
	if handled, err := m.startFromCurrentState(ctx, instanceID, metadata, request); handled {
		return err
	}
	if err := m.volumes.VerifyAttached(ctx, instanceID, records.MountedVolumes(metadata.VolumeAttachments)); err != nil {
		return err
	}
	if err := m.refreshPlatformBundles(ctx, &metadata); err != nil {
		return err
	}
	if err := m.admission.ValidateShape(instanceID, admissionInstance(metadata).Active()); err != nil {
		return err
	}
	reservation, err := m.admission.Reserve(ctx, instanceID, admissionInstance(metadata).Active())
	if err != nil {
		return err
	}
	defer reservation.Finish()
	assets, err := m.launcher.ResolveAssets(ctx)
	if err != nil {
		return err
	}
	records.RecordAssets(&metadata, assets)
	if metadata.GPUQuota > 0 {
		defer m.gpuAllocator.Finish(metadata.ID)
	}
	transaction := rollback.NewTransaction()
	defer func() {
		if returnErr != nil {
			returnErr = errors.Join(returnErr, transaction.Rollback(ctx))
		}
	}()
	if err := m.prepareStart(ctx, transaction, &metadata); err != nil {
		return err
	}
	bootStartedAt := time.Now()
	boot := &vm.PhaseTimer{}
	if err := m.bootInstance(ctx, transaction, &metadata, assets, request.SecretEnv, boot); err != nil {
		return errors.Join(err, m.persistFailedStart(ctx, transaction, &metadata))
	}
	transaction.Commit()
	m.logInstanceReady(ctx, metadata, append([]any{
		"total_ms", time.Since(startupStartedAt).Milliseconds(),
		"prepare_ms", bootStartedAt.Sub(startupStartedAt).Milliseconds(),
	}, boot.Attributes()...))
	return nil
}

func (m *Manager) readStartableInstance(instanceID string) (instancestore.Record, error) {
	metadata, err := instancestore.Read(m.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) {
		return instancestore.Record{}, microvm.Errorf(microvm.CodeNotFound, operationStart, "instance %s not found", instanceID)
	}
	if err != nil {
		return instancestore.Record{}, err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionStart, metadata.State); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}

func (m *Manager) startFromCurrentState(ctx context.Context, instanceID string, metadata instancestore.Record, request microvm.StartRequest) (bool, error) {
	switch metadata.State {
	case microvm.StateStarted:
		process := m.launcher.VM(records.VMSpec(metadata)).Process(ctx)
		if !process.Running() {
			return false, nil
		}
		return true, m.adoptRunningProcess(&metadata, process)
	case microvm.StatePaused:
		return true, m.resumeLocked(ctx, instanceID)
	case microvm.StateStandby:
		return true, m.restoreOrColdBootLocked(ctx, instanceID, request)
	default:
		return false, nil
	}
}

func (m *Manager) adoptRunningProcess(metadata *instancestore.Record, process vmm.Process) error {
	if metadata.PID == process.PID {
		return nil
	}
	metadata.PID = process.PID
	if err := m.writeInstance(*metadata); err != nil {
		return fmt.Errorf("persist recovered instance process identity: %w", err)
	}
	return nil
}

func (m *Manager) prepareStart(ctx context.Context, transaction *rollback.Transaction, metadata *instancestore.Record) error {
	allocatedNetwork, err := m.attachInstanceNetwork(ctx, metadata)
	if err != nil {
		return fmt.Errorf("attach instance network before start: %w", err)
	}
	if allocatedNetwork {
		if err := transaction.Defer("instance network", func(rollbackCtx context.Context) error {
			return m.detachStartNetwork(rollbackCtx, metadata)
		}); err != nil {
			return err
		}
	}
	if err := m.writeInstanceConfigDrive(records.VMSpec(*metadata), *metadata); err != nil {
		return err
	}
	if allocatedNetwork {
		if err := m.writeInstance(*metadata); err != nil {
			return fmt.Errorf("persist instance network before start: %w", err)
		}
	}
	if len(metadata.GPUAssignments) > 0 {
		if err := m.releaseGPUDevices(ctx, metadata); err != nil {
			return fmt.Errorf("release stale GPU lease before start: %w", err)
		}
	}
	if err := m.assignStartGPUDevices(ctx, transaction, metadata); err != nil {
		return err
	}
	return m.cleanupExitedRuntimeArtifacts(ctx, *metadata)
}

func (m *Manager) assignStartGPUDevices(ctx context.Context, transaction *rollback.Transaction, metadata *instancestore.Record) error {
	if metadata.GPUQuota <= 0 {
		return nil
	}
	if err := m.assignGPUs(ctx, metadata, true); err != nil {
		return err
	}
	if err := transaction.Defer("instance GPU lease", func(rollbackCtx context.Context) error {
		return m.releaseGPUDevices(rollbackCtx, metadata)
	}); err != nil {
		return err
	}
	return m.writeInstance(*metadata)
}

func (m *Manager) detachStartNetwork(ctx context.Context, metadata *instancestore.Record) error {
	if err := m.releaseNetwork(ctx, *metadata); err != nil {
		return err
	}
	clearNetworkIdentity(metadata)
	if err := m.writeInstance(*metadata); err != nil {
		return fmt.Errorf("persist released instance network: %w", err)
	}
	return nil
}

func (m *Manager) persistFailedStart(ctx context.Context, transaction *rollback.Transaction, metadata *instancestore.Record) error {
	rollbackErr := transaction.Rollback(ctx)
	metadata.PID = 0
	return errors.Join(
		rollbackErr,
		annotate("persist failed instance start", m.PersistState(metadata, microvm.StateError)),
	)
}

func (m *Manager) Admit(ctx context.Context, instanceID string, generation int) error {
	if err := admission.RequireGeneration(generation); err != nil {
		return err
	}
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	return m.admitAssignmentGeneration(&metadata, generation)
}

func (m *Manager) admitAssignmentGeneration(metadata *instancestore.Record, generation int) error {
	advances, err := admission.AdvancesGeneration(metadata.ID, metadata.Identity.AssignmentGeneration, generation)
	if err != nil || !advances {
		return err
	}
	metadata.Identity.AssignmentGeneration = generation
	metadata.RawRequest.Identity.AssignmentGeneration = generation
	metadata.UsageMeter = metadata.UsageMeter.Restarted(uuid.NewString(), time.Now().UTC())
	if err := m.writeInstance(*metadata); err != nil {
		return fmt.Errorf("persist instance assignment generation %d: %w", generation, err)
	}
	return nil
}
