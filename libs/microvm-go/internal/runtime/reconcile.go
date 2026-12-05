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
	"os"
	goruntime "runtime"
	"sync"
	"time"

	"golang.org/x/sync/errgroup"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/jail"
	"github.com/snapflowio/microvm-go/network"
	"github.com/snapflowio/microvm-go/types"
)

type reconcileReport struct {
	Failed map[string]error
}

type reconciledInstances struct {
	allocations     map[string]network.Allocation
	namespaceOwners map[string]int
	policies        []network.PolicyBinding
	instances       map[string]state.InstanceMetadata
	quarantined     map[string]struct{}
	mu              sync.Mutex
}

func newReconciledInstances() *reconciledInstances {
	return &reconciledInstances{
		allocations:     make(map[string]network.Allocation),
		namespaceOwners: make(map[string]int),
		instances:       make(map[string]state.InstanceMetadata),
		quarantined:     make(map[string]struct{}),
	}
}

func (recovered *reconciledInstances) retain(metadata state.InstanceMetadata) error {
	if metadata.State == types.RuntimeStateDestroyed {
		return nil
	}
	recovered.mu.Lock()
	defer recovered.mu.Unlock()
	recovered.instances[metadata.ID] = metadata
	if !instanceHasNetwork(metadata) {
		return nil
	}
	policy, err := instanceEgressPolicy(metadata)
	if err != nil {
		return fmt.Errorf("restore instance egress policy: %w", err)
	}
	recovered.allocations[metadata.ID] = *metadata.Network
	recovered.policies = append(recovered.policies, instancePolicyBinding(metadata, policy))
	if metadata.PID <= 0 {
		return nil
	}
	running, err := jail.ProcessInScope(metadata.PID, vmmSlot(metadata))
	if err != nil {
		return fmt.Errorf("check whether the microVM of instance %s still runs: %w", metadata.ID, err)
	}
	if running {
		recovered.namespaceOwners[metadata.ID] = metadata.PID
	}
	return nil
}

func (recovered *reconciledInstances) quarantine(instanceID string) {
	recovered.mu.Lock()
	defer recovered.mu.Unlock()
	recovered.quarantined[instanceID] = struct{}{}
}

func (b *Backend) reconcile(ctx context.Context) (reconcileReport, error) {
	report := reconcileReport{Failed: make(map[string]error)}
	if err := b.reconcileGPULeaseJournals(ctx); err != nil {
		return report, fmt.Errorf("reconcile dedicated GPU leases: %w", err)
	}
	entries, err := os.ReadDir(b.paths.InstancesDir())
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return report, fmt.Errorf("list instance state for reconciliation: %w", err)
	}
	recovered := newReconciledInstances()
	var failedMu sync.Mutex
	var group errgroup.Group
	group.SetLimit(goruntime.GOMAXPROCS(0))
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		if err := ctx.Err(); err != nil {
			return report, errors.Join(err, group.Wait())
		}
		instanceID := entry.Name()
		group.Go(func() error {
			instanceErr := b.reconcileEntry(ctx, instanceID, recovered)
			if instanceErr == nil {
				return nil
			}
			failedMu.Lock()
			defer failedMu.Unlock()
			report.Failed[instanceID] = instanceErr
			return nil
		})
	}
	if err := group.Wait(); err != nil {
		return report, err
	}
	if err := ctx.Err(); err != nil {
		return report, err
	}
	return report, b.reconcileHostResources(ctx, recovered)
}

func (b *Backend) reconcileHostResources(ctx context.Context, recovered *reconciledInstances) error {
	return errors.Join(
		annotate("reconcile instance networks", b.networks.Reconcile(ctx, recovered.allocations, recovered.namespaceOwners)),
		annotate("reconcile instance egress policies", b.networks.ReconcileEgressPolicies(ctx, recovered.policies)),
		annotate("reconcile VMM identities", b.jailIdentities.Retain(b.instanceStateExists)),
		annotate(
			"reconcile instance volumes",
			b.reconcileVolumeAttachments(ctx, recovered.instances, recovered.quarantined),
		),
	)
}

func (b *Backend) reconcileEntry(ctx context.Context, instanceID string, recovered *reconciledInstances) error {
	metadata, err := state.ReadInstanceMetadata(b.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) {
		return b.removeOrphanInstanceState(instanceID)
	}
	if err != nil {
		recovered.quarantine(instanceID)
		return fmt.Errorf("read instance metadata: %w", err)
	}
	if err := b.completeInterruptedPoolClaim(instanceID, metadata); err != nil {
		recovered.quarantine(instanceID)
		return err
	}
	if isPoolMember(metadata) {
		if err := b.discardInterruptedPoolMember(ctx, metadata); err != nil {
			return fmt.Errorf("reconcile interrupted template pool member: %w", err)
		}
		return nil
	}
	if isInternalBuilder(metadata) {
		if err := b.reconcileInternalBuilder(ctx, metadata); err != nil {
			return fmt.Errorf("reconcile internal builder: %w", err)
		}
		return nil
	}
	if isUtilityVM(metadata) {
		if err := b.discardUtilityVM(ctx, metadata.ID); err != nil {
			return fmt.Errorf("reconcile interrupted utility VM: %w", err)
		}
		return nil
	}
	if err := b.removeDiscardedSnapshots(metadata.ID); err != nil {
		return errors.Join(err, recovered.retain(metadata))
	}
	reconciled, err := b.reconcileInstanceMetadata(ctx, metadata)
	if err != nil {
		return errors.Join(err, recovered.retain(metadata))
	}
	return recovered.retain(reconciled)
}

func (b *Backend) reconcileInternalBuilder(ctx context.Context, metadata state.InstanceMetadata) error {
	if process := b.runningProcess(ctx, metadata); process.Running() {
		if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
			return fmt.Errorf("terminate orphaned builder VMM: %w", err)
		}
	}
	return errors.Join(
		annotate("release orphaned builder network", b.releaseNetwork(ctx, metadata)),
		annotate("remove orphaned builder state", b.removeInstanceStateDirectories(metadata.ID)),
	)
}

func (b *Backend) reconcileInstanceMetadata(ctx context.Context, metadata state.InstanceMetadata) (state.InstanceMetadata, error) {
	nextState := metadata.State
	process := b.runningProcess(ctx, metadata)
	if process.Running() {
		observeRunning(&metadata.RunningMeter, time.Now().UTC())
		var err error
		if process, nextState, err = b.reconcileLiveProcess(ctx, &metadata, process); err != nil {
			return metadata, err
		}
	}
	if process.Running() {
		metadata.PID = process.PID
		return metadata, b.persistRuntimeState(&metadata, nextState)
	}
	return b.reconcileExitedProcess(ctx, metadata, nextState)
}

func (b *Backend) reconcileLiveProcess(
	ctx context.Context,
	metadata *state.InstanceMetadata,
	process cloudhypervisor.Process,
) (cloudhypervisor.Process, types.RuntimeState, error) {
	nextState := metadata.State
	if metadata.TemplateSeed {
		return b.terminateInterruptedSeed(ctx, *metadata, process)
	}
	var err error
	if nextState == types.RuntimeStateCreating || nextState == types.RuntimeStateStarting {
		if process, err = b.reconcileInFlightStartup(ctx, *metadata, process); err != nil || !process.Running() {
			return process, nextState, err
		}
	}
	if metadata.RestoreIdentityPending {
		if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
			return process, nextState, fmt.Errorf("terminate restore with uncommitted guest identity: %w", err)
		}
		metadata.PID = 0
		return cloudhypervisor.Process{}, types.RuntimeStateRestoring, nil
	}
	if metadata.SnapshotIdentityQuiesced {
		if process, err = b.reconcileQuiescedSource(ctx, metadata, process); err != nil || !process.Running() {
			return process, nextState, err
		}
		nextState = metadata.State
	}
	return settleLiveState(metadata, process, nextState)
}

func (b *Backend) terminateInterruptedSeed(
	ctx context.Context,
	metadata state.InstanceMetadata,
	process cloudhypervisor.Process,
) (cloudhypervisor.Process, types.RuntimeState, error) {
	slog.WarnContext(ctx, "terminating interrupted runtime template seed", "instance_id", metadata.ID, "state", metadata.State)
	if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
		return process, metadata.State, fmt.Errorf("terminate interrupted runtime template seed: %w", err)
	}
	return cloudhypervisor.Process{}, metadata.State, nil
}

func (b *Backend) reconcileInFlightStartup(ctx context.Context, metadata state.InstanceMetadata, process cloudhypervisor.Process) (cloudhypervisor.Process, error) {
	readinessErr := b.awaitInFlightStartup(ctx, metadata, process)
	if readinessErr == nil {
		return process, nil
	}
	slog.WarnContext(ctx, "terminating incomplete runtime startup", "instance_id", metadata.ID, "error", readinessErr)
	if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
		return process, errors.Join(readinessErr, fmt.Errorf("terminate incomplete runtime startup: %w", err))
	}
	return cloudhypervisor.Process{}, nil
}

func (b *Backend) awaitInFlightStartup(ctx context.Context, metadata state.InstanceMetadata, process cloudhypervisor.Process) error {
	client, err := guestcontrol.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		return fmt.Errorf("create instance readiness client: %w", err)
	}
	defer client.Close()
	if err := b.waitForGuestReadyWithClient(ctx, metadata, process, client); err != nil {
		return err
	}
	if err := b.waitForGuestServicesReady(ctx, metadata, process, client); err != nil {
		return err
	}
	return b.waitForWorkloadReadyWithClient(ctx, metadata, process, client)
}

func (b *Backend) reconcileQuiescedSource(ctx context.Context, metadata *state.InstanceMetadata, process cloudhypervisor.Process) (cloudhypervisor.Process, error) {
	recoverErr := b.recoverQuiescedSnapshotSource(ctx, metadata)
	if recoverErr == nil {
		return b.runningProcess(ctx, *metadata), nil
	}
	slog.WarnContext(
		ctx, "failed to recover quiesced snapshot source; stopping inconsistent VM",
		"instance_id", metadata.ID,
		"error", recoverErr,
	)
	if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
		return process, errors.Join(recoverErr, fmt.Errorf("terminate unrecoverable snapshot source: %w", err))
	}
	return cloudhypervisor.Process{}, nil
}

func settleLiveState(metadata *state.InstanceMetadata, process cloudhypervisor.Process, nextState types.RuntimeState) (cloudhypervisor.Process, types.RuntimeState, error) {
	switch nextState {
	case types.RuntimeStateCreating, types.RuntimeStateStarting, types.RuntimeStateRestoring:
		metadata.StartedAt = timePointer(time.Now().UTC())
		metadata.StoppedAt = nil
		return process, types.RuntimeStateStarted, nil
	case types.RuntimeStateStarted, types.RuntimeStatePaused:
		return process, nextState, nil
	default:
		if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
			return process, nextState, fmt.Errorf("terminate VMM inconsistent with persisted state %s: %w", nextState, err)
		}
		return cloudhypervisor.Process{}, nextState, nil
	}
}

func (b *Backend) reconcileExitedProcess(
	ctx context.Context,
	metadata state.InstanceMetadata,
	nextState types.RuntimeState,
) (state.InstanceMetadata, error) {
	if err := b.cleanupExitedRuntimeArtifacts(ctx, metadata); err != nil {
		return metadata, err
	}
	metadata.PID = 0
	if err := b.releaseGPUDevices(ctx, &metadata); err != nil {
		return metadata, fmt.Errorf("release stale instance GPU lease: %w", err)
	}
	now := time.Now().UTC()
	metadata.StoppedAt = &now
	if metadata.RunningMeter.Since != nil {
		meterRunningTransition(&metadata.RunningMeter, types.RuntimeStateStopped, lastObservedRunning(metadata.RunningMeter))
	}
	if nextState == types.RuntimeStateDestroying || nextState == types.RuntimeStateDestroyed {
		return metadata, b.removeDestroyedInstance(ctx, metadata)
	}
	nextState = exitedProcessState(metadata, nextState, b.ownsLatestSnapshot(metadata))
	if nextState != types.RuntimeStateStandby {
		if err := b.forgetInstanceSnapshot(&metadata); err != nil {
			return metadata, fmt.Errorf("discard the snapshot the instance does not own: %w", err)
		}
	}
	if nextState == types.RuntimeStateStopped && unplannedStop(metadata.State) {
		if err := b.readWorkloadExit(&metadata); err != nil {
			slog.WarnContext(ctx, "failed to read instance workload exit status", "instance_id", metadata.ID, "error", err)
		}
		recordUnplannedStop(&metadata, interruptedByRestartReason, metadata.State == types.RuntimeStateStarted, now)
	}
	return metadata, b.persistRuntimeState(&metadata, nextState)
}

func exitedProcessState(metadata state.InstanceMetadata, nextState types.RuntimeState, ownsSnapshot bool) types.RuntimeState {
	if metadata.SnapshotIdentityQuiesced && !metadata.RestoreIdentityPending && ownsSnapshot {
		nextState = types.RuntimeStateStandby
	}
	switch nextState {
	case types.RuntimeStateRestoring, types.RuntimeStateStandby:
		if ownsSnapshot {
			return types.RuntimeStateStandby
		}
		return types.RuntimeStateStopped
	case types.RuntimeStateCreating, types.RuntimeStateStarting, types.RuntimeStatePullingImage:
		return types.RuntimeStateError
	case types.RuntimeStateStarted, types.RuntimeStatePaused, types.RuntimeStateStopping, types.RuntimeStateResizing:
		return types.RuntimeStateStopped
	default:
		return nextState
	}
}

func unplannedStop(previous types.RuntimeState) bool {
	switch previous {
	case types.RuntimeStateStarted, types.RuntimeStatePaused, types.RuntimeStateRestoring,
		types.RuntimeStateStandby, types.RuntimeStateResizing:
		return true
	default:
		return false
	}
}

func (b *Backend) removeDestroyedInstance(ctx context.Context, metadata state.InstanceMetadata) error {
	if err := b.releaseNetwork(ctx, metadata); err != nil {
		return err
	}
	if err := b.detachVolumeAttachments(ctx, metadata); err != nil {
		return err
	}
	return b.removeInstanceStateDirectories(metadata.ID)
}

func removeStaleRuntimeArtifact(path string) error {
	if path == "" {
		return nil
	}
	return fileio.Remove(path, "stale runtime artifact")
}

func (b *Backend) removeOrphanInstanceState(instanceID string) error {
	if process, err := cloudhypervisor.ReadPID(b.paths.InstancePID(instanceID)); err == nil {
		if err := cloudhypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
			return fmt.Errorf("terminate orphan VMM: %w", err)
		}
	}
	if err := b.removeInstanceStateDirectories(instanceID); err != nil {
		return fmt.Errorf("remove orphan instance directory: %w", err)
	}
	return nil
}

func timePointer(value time.Time) *time.Time {
	return &value
}
