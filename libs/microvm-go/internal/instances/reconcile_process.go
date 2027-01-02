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
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func (m *Manager) reconcileLiveProcess(
	ctx context.Context,
	metadata *instancestore.Record,
	process vmm.Process,
) (vmm.Process, microvm.State, error) {
	nextState := metadata.State
	m.thawInterruptedCopy(ctx, *metadata, process)
	if metadata.TemplateSeed || unfinishedTemplateStart(*metadata) || nextState == microvm.StateCreating || nextState == microvm.StateStarting {
		return m.terminateInterruptedStartup(ctx, *metadata, process)
	}
	if metadata.RestoreIdentityPending {
		if err := m.launcher.Terminate(ctx, process); err != nil {
			return process, nextState, fmt.Errorf("terminate restore with uncommitted guest identity: %w", err)
		}
		metadata.PID = 0
		return vmm.Process{}, microvm.StateRestoring, nil
	}
	if metadata.SnapshotIdentityQuiesced {
		var err error
		if process, err = m.reconcileQuiescedSource(ctx, metadata, process); err != nil || !process.Running() {
			return process, nextState, err
		}
		nextState = metadata.State
	}
	return m.settleLiveState(ctx, metadata, process, nextState)
}

func (m *Manager) thawInterruptedCopy(ctx context.Context, metadata instancestore.Record, process vmm.Process) {
	if !m.features.DiskFreeze {
		return
	}
	attachments := records.MountedVolumes(metadata.VolumeAttachments)
	serials := volumes.DiskSerials(attachments, volumes.WritableMountPaths(attachments))
	if metadata.SnapshotIdentityQuiesced {
		serials = append(serials, guestconfig.OverlayDiskSerial)
	}
	if err := m.launcher.VM(records.VMSpec(metadata)).ThawDisks(process, serials); err != nil {
		m.logger.ErrorContext(ctx, "could not thaw the disks of an interrupted copy; the workload cannot write to them", "instance_id", metadata.ID, "error", err)
	}
}

func (m *Manager) terminateInterruptedStartup(
	ctx context.Context,
	metadata instancestore.Record,
	process vmm.Process,
) (vmm.Process, microvm.State, error) {
	m.logger.WarnContext(ctx, "terminating interrupted runtime startup", "instance_id", metadata.ID, "state", metadata.State, "template_seed", metadata.TemplateSeed)
	if err := m.launcher.Terminate(ctx, process); err != nil {
		return process, metadata.State, fmt.Errorf("terminate interrupted runtime startup: %w", err)
	}
	return vmm.Process{}, metadata.State, nil
}

func (m *Manager) reconcileQuiescedSource(ctx context.Context, metadata *instancestore.Record, process vmm.Process) (vmm.Process, error) {
	if err := m.launcher.VM(records.VMSpec(*metadata)).RestoreSnapshotWriteLimits(ctx); err != nil {
		m.logger.WarnContext(ctx, "could not restore the disk write limits of an interrupted snapshot source", "instance_id", metadata.ID, "error", err)
	}
	recoverErr := m.resumeSnapshotSource(ctx, metadata)
	if recoverErr == nil {
		return m.launcher.VM(records.VMSpec(*metadata)).Process(ctx), nil
	}
	m.logger.WarnContext(
		ctx, "failed to recover quiesced snapshot source; stopping inconsistent VM",
		"instance_id", metadata.ID,
		"error", recoverErr,
	)
	if err := m.launcher.Terminate(ctx, process); err != nil {
		return process, errors.Join(recoverErr, fmt.Errorf("terminate unrecoverable snapshot source: %w", err))
	}
	return vmm.Process{}, nil
}

func (m *Manager) settleLiveState(ctx context.Context, metadata *instancestore.Record, process vmm.Process, nextState microvm.State) (vmm.Process, microvm.State, error) {
	switch nextState {
	case microvm.StateRestoring:
		metadata.StartedAt = new(time.Now().UTC())
		metadata.StoppedAt = nil
		return process, microvm.StateStarted, nil
	case microvm.StateStarted, microvm.StatePaused:
		return process, nextState, nil
	default:
		if err := m.launcher.Terminate(ctx, process); err != nil {
			return process, nextState, fmt.Errorf("terminate VMM inconsistent with persisted state %s: %w", nextState, err)
		}
		return vmm.Process{}, nextState, nil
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
	if metadata.UsageMeter.Running.Since != nil {
		records.MeterRunningTransition(&metadata.UsageMeter.Running, microvm.StateStopped, records.LastObservedRunning(metadata.UsageMeter.Running))
	}
	if unfinishedTemplateStart(metadata) || nextState == microvm.StateDestroying || nextState == microvm.StateDestroyed {
		if err := m.removeDestroyedInstance(ctx, metadata); err != nil {
			return metadata, err
		}
		metadata.State = microvm.StateDestroyed
		return metadata, nil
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

func unfinishedTemplateStart(metadata instancestore.Record) bool {
	return metadata.TemplateKey != "" && !metadata.WorkloadInitialized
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
