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
	"runtime"
	"sync"
	"time"

	"golang.org/x/sync/errgroup"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/vm"
)

type reconcileReport struct {
	Failed map[string]error
}

type reconciledInstances struct {
	allocations     map[string]network.Allocation
	namespaceOwners map[string]int
	policies        []network.PolicyBinding
	instances       map[string]instancestore.Record
	quarantined     map[string]struct{}
	mu              sync.Mutex
}

func newReconciledInstances() *reconciledInstances {
	return &reconciledInstances{
		allocations:     make(map[string]network.Allocation),
		namespaceOwners: make(map[string]int),
		instances:       make(map[string]instancestore.Record),
		quarantined:     make(map[string]struct{}),
	}
}

func (recovered *reconciledInstances) retain(metadata instancestore.Record) error {
	if metadata.State == microvm.StateDestroyed {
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
	recovered.allocations[metadata.ID] = network.Allocation(*metadata.Network)
	recovered.policies = append(recovered.policies, instancePolicyBinding(metadata, policy))
	if metadata.PID <= 0 {
		return nil
	}
	running, err := jail.ProcessInScope(metadata.PID, vmSpec(metadata).Slot())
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

func (m *Manager) reconcile(ctx context.Context) (reconcileReport, error) {
	report := reconcileReport{Failed: make(map[string]error)}
	if err := m.gpuAllocator.Reconcile(ctx); err != nil {
		return report, fmt.Errorf("reconcile dedicated GPU leases: %w", err)
	}
	entries, err := os.ReadDir(m.paths.InstancesDir())
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return report, fmt.Errorf("list instance state for reconciliation: %w", err)
	}
	recovered := newReconciledInstances()
	var failedMu sync.Mutex
	var group errgroup.Group
	group.SetLimit(runtime.GOMAXPROCS(0))
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		if err := ctx.Err(); err != nil {
			return report, errors.Join(err, group.Wait())
		}
		instanceID := entry.Name()
		group.Go(func() error {
			instanceErr := m.reconcileEntry(ctx, instanceID, recovered)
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
	return report, m.reconcileMachineResources(ctx, recovered)
}

func (m *Manager) reconcileMachineResources(ctx context.Context, recovered *reconciledInstances) error {
	return errors.Join(
		annotate("reconcile instance networks", m.networks.Reconcile(ctx, recovered.allocations, recovered.namespaceOwners)),
		annotate("reconcile instance egress policies", m.networks.ReconcileEgressPolicies(ctx, recovered.policies)),
		annotate("reconcile VMM identities", m.jailIdentities.Retain(m.instanceStateExists)),
		annotate(
			"reconcile instance volumes",
			m.volumes.Reconcile(ctx, volumeAttachments(recovered.instances), recovered.quarantined),
		),
	)
}

func (m *Manager) reconcileEntry(ctx context.Context, instanceID string, recovered *reconciledInstances) error {
	metadata, err := instancestore.Read(m.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) {
		return m.removeOrphanInstanceState(ctx, instanceID)
	}
	if err != nil {
		recovered.quarantine(instanceID)
		return fmt.Errorf("read instance metadata: %w", err)
	}
	if err := m.completeInterruptedPoolClaim(instanceID, metadata); err != nil {
		recovered.quarantine(instanceID)
		return err
	}
	if metadata.PoolMember() {
		if err := m.discardInterruptedPoolMember(ctx, metadata); err != nil {
			return fmt.Errorf("reconcile interrupted template pool member: %w", err)
		}
		return nil
	}
	if vmKind(metadata) == vm.KindBuilder {
		if err := m.reconcileInternalBuilder(ctx, metadata); err != nil {
			return fmt.Errorf("reconcile internal builder: %w", err)
		}
		return nil
	}
	if vmKind(metadata).Utility() {
		if err := m.discardUtilityVM(ctx, metadata.ID); err != nil {
			return fmt.Errorf("reconcile interrupted utility VM: %w", err)
		}
		return nil
	}
	if err := m.snapshots.RemoveDiscarded(metadata.ID); err != nil {
		return errors.Join(err, recovered.retain(metadata))
	}
	reconciled, err := m.reconcileInstanceMetadata(ctx, metadata)
	if err != nil {
		return errors.Join(err, recovered.retain(metadata))
	}
	return recovered.retain(reconciled)
}

func (m *Manager) reconcileInternalBuilder(ctx context.Context, metadata instancestore.Record) error {
	if process := m.launcher.VM(vmSpec(metadata)).Process(ctx); process.Running() {
		if err := m.launcher.Terminate(ctx, process); err != nil {
			return fmt.Errorf("terminate orphaned builder VMM: %w", err)
		}
	}
	return errors.Join(
		annotate("release orphaned builder network", m.releaseNetwork(ctx, metadata)),
		annotate("remove orphaned builder state", m.removeInstanceStateDirectories(metadata.ID)),
	)
}

func (m *Manager) reconcileInstanceMetadata(ctx context.Context, metadata instancestore.Record) (instancestore.Record, error) {
	nextState := metadata.State
	process := m.launcher.VM(vmSpec(metadata)).Process(ctx)
	if process.Running() {
		observeRunning(&metadata.RunningMeter, time.Now().UTC())
		var err error
		if process, nextState, err = m.reconcileLiveProcess(ctx, &metadata, process); err != nil {
			return metadata, err
		}
	}
	if process.Running() {
		metadata.PID = process.PID
		return metadata, m.PersistState(&metadata, nextState)
	}
	return m.reconcileExitedProcess(ctx, metadata, nextState)
}

func (m *Manager) removeDestroyedInstance(ctx context.Context, metadata instancestore.Record) error {
	if err := m.releaseNetwork(ctx, metadata); err != nil {
		return err
	}
	if err := m.volumes.DetachAll(ctx, metadata.ID, mountedVolumes(metadata.VolumeAttachments)); err != nil {
		return err
	}
	return m.removeInstanceStateDirectories(metadata.ID)
}

func removeStaleRuntimeArtifact(path string) error {
	if path == "" {
		return nil
	}
	return fileio.Remove(path, "stale runtime artifact")
}

func (m *Manager) removeOrphanInstanceState(ctx context.Context, instanceID string) error {
	if process, err := cloudhypervisor.ReadPID(m.paths.InstancePID(instanceID)); err == nil {
		if err := m.launcher.Terminate(ctx, process); err != nil {
			return fmt.Errorf("terminate orphan VMM: %w", err)
		}
	}
	if err := m.removeInstanceStateDirectories(instanceID); err != nil {
		return fmt.Errorf("remove orphan instance directory: %w", err)
	}
	return nil
}

func timePointer(value time.Time) *time.Time {
	return &value
}
