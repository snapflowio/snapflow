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
	"github.com/snapflowio/microvm-go/internal/forks"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/templates"
)

func (vms TemplateVMs) PrepareMember(ctx context.Context, memberID, keyID string, key templates.Key, seedID string) (templates.Member, error) {
	target := microvm.ForkRequest{ID: memberID, AssignmentGeneration: templates.SeedGeneration}
	if err := vms.manager.forkTemplate(ctx, keyID, key, seedID, target, forks.Options{AvailableCapacity: true}); err != nil {
		return templates.Member{}, errors.Join(err, annotate("discard unfinished template pool member", vms.manager.destroyPoolMember(ctx, memberID)))
	}
	process, err := vms.manager.restorePoolMember(ctx, keyID, memberID)
	if err != nil {
		return templates.Member{}, errors.Join(err, annotate("discard unfinished template pool member", vms.manager.destroyPoolMember(ctx, memberID)))
	}
	return templates.Member{ID: memberID, Process: process}, nil
}

func (m *Manager) restorePoolMember(ctx context.Context, keyID, memberID string) (cloudhypervisor.Process, error) {
	guard, err := m.lifecycle.Lock(ctx, memberID)
	if err != nil {
		return cloudhypervisor.Process{}, fmt.Errorf("lock template pool member: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readInstance(memberID)
	if err != nil {
		return cloudhypervisor.Process{}, err
	}
	metadata.TemplateKey = keyID
	metadata.TemplatePool = keyID
	if err := m.validateStandbyRestore(ctx, metadata); err != nil {
		return cloudhypervisor.Process{}, err
	}
	if err := m.snapshots.GateWriter(ctx, &metadata, snapshots.RestoreKindTemplate); err != nil {
		return cloudhypervisor.Process{}, templates.Unavailable(err)
	}
	reservation, err := m.admission.ReserveAvailable(ctx, memberID, admissionInstance(metadata).Active())
	if err != nil {
		return cloudhypervisor.Process{}, err
	}
	defer reservation.Finish()
	attempt := &restoreAttempt{metadata: metadata, kind: snapshots.RestoreKindTemplate, snapshotDir: m.paths.InstanceLatestSnapshot(memberID)}
	if err := m.snapshots.ValidateStandby(attempt.metadata, attempt.snapshotDir); err != nil {
		return cloudhypervisor.Process{}, err
	}
	if err := m.beginRestore(ctx, attempt); err != nil {
		return cloudhypervisor.Process{}, err
	}
	timings := restoreTimings{startedAt: time.Now()}
	if err := m.launchRestore(ctx, attempt, &timings); err != nil {
		return cloudhypervisor.Process{}, err
	}
	if err := cloudhypervisor.WritePID(m.paths.InstancePID(memberID), attempt.process); err != nil {
		return cloudhypervisor.Process{}, fmt.Errorf("write template pool member VMM pid: %w", err)
	}
	attempt.metadata.PID = attempt.process.PID
	attempt.metadata.VMMVersion = m.launcher.VMMVersion()
	if err := m.persistSessionRuntimeState(&attempt.metadata, microvm.StatePaused); err != nil {
		return cloudhypervisor.Process{}, fmt.Errorf("persist template pool member: %w", err)
	}
	return attempt.process, nil
}

func (m *Manager) claimPooledTemplate(ctx context.Context, keyID string, request microvm.CreateRequest, timings *templateTimings) (bool, error) {
	if err := applyTemplateTargetRequest(&instancestore.Record{}, keyID, request); err != nil {
		return false, err
	}
	member, found := m.templatePool.Take(keyID)
	if !found {
		return false, nil
	}
	m.templatePool.Signal()
	if !m.admission.WithdrawPreemptible(member.ID) {
		return false, nil
	}
	err := m.claimPoolMember(ctx, keyID, member, request, timings)
	if err == nil {
		return true, nil
	}
	var unavailable *templates.UnavailableError
	if ctx.Err() == nil && errors.As(err, &unavailable) {
		m.logger.WarnContext(ctx, "pooled runtime template VM was unusable; forking the template", "instance_id", request.ID, "template_key", keyID, "error", err)
		return false, nil
	}
	return false, err
}

func (m *Manager) claimPoolMember(
	ctx context.Context,
	keyID string,
	member templates.Member,
	request microvm.CreateRequest,
	timings *templateTimings,
) error {
	guard, err := m.lifecycle.LockMany(ctx, member.ID, request.ID)
	if err != nil {
		return errors.Join(fmt.Errorf("lock template pool claim: %w", err), m.destroyPoolMember(ctx, member.ID))
	}
	claimed, err := m.commitPoolClaim(ctx, keyID, member, request)
	if err != nil {
		guard.Release()
		return templates.Unavailable(errors.Join(err, annotate("discard unusable template pool member", m.destroyPoolMember(ctx, member.ID))))
	}
	timings.forkReadyAt = timings.seedReadyAt
	timings.targetConfiguredAt = time.Now()
	attempt := &restoreAttempt{
		metadata:    claimed,
		kind:        snapshots.RestoreKindTemplate,
		snapshotDir: m.paths.InstanceLatestSnapshot(claimed.ID),
		process:     member.Process,
	}
	resumeErr := m.resumeClaimedPoolMember(ctx, attempt, request)
	guard.Release()
	if resumeErr == nil {
		return nil
	}
	failure := errors.Join(fmt.Errorf("resume pooled runtime template VM: %w", resumeErr), m.cleanupTemplateTarget(ctx, claimed.ID))
	if attempt.initializationStarted {
		return failure
	}
	return templates.Unavailable(failure)
}

func (m *Manager) resumeClaimedPoolMember(ctx context.Context, attempt *restoreAttempt, request microvm.CreateRequest) error {
	policy, err := instanceEgressPolicy(attempt.metadata)
	if err != nil {
		return err
	}
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(attempt.metadata, policy)); err != nil {
		return fmt.Errorf("apply instance egress policy: %w", err)
	}
	timings := restoreTimings{startedAt: time.Now()}
	initialization, err := m.templateWorkloadInitialization(attempt.metadata, request)
	if err != nil {
		return err
	}
	return m.resumeRestored(ctx, attempt, microvm.StartRequest{Initialization: initialization}, &timings)
}

func (m *Manager) commitPoolClaim(ctx context.Context, keyID string, member templates.Member, request microvm.CreateRequest) (instancestore.Record, error) {
	pooled, err := m.readInstance(member.ID)
	if err != nil {
		return instancestore.Record{}, err
	}
	if pooled.TemplatePool != keyID || pooled.State != microvm.StatePaused || !member.Process.Running() {
		return instancestore.Record{}, fmt.Errorf("template pool member %s is no longer a paused VM of template %s", member.ID, keyID)
	}
	claimed := pooled
	if err := applyTemplateTargetRequest(&claimed, keyID, request); err != nil {
		return instancestore.Record{}, err
	}
	rollback, err := m.reassignPoolMemberResources(ctx, &claimed, request.ID)
	if err != nil {
		return instancestore.Record{}, err
	}
	claimed.ID = request.ID
	claimed.VMMSlot = member.ID
	claimed.CreatedAt = time.Now().UTC()
	claimed.State = microvm.StateRestoring
	m.assignInstancePaths(&claimed)
	if err := m.moveClaimedPoolMember(pooled, claimed); err != nil {
		return instancestore.Record{}, errors.Join(err, rollback(context.WithoutCancel(ctx)))
	}
	m.admission.Set(claimed.ID, admissionInstance(claimed).Allocation())
	m.admission.Remove(member.ID)
	return claimed, nil
}

func (m *Manager) reassignPoolMemberResources(
	ctx context.Context,
	claimed *instancestore.Record,
	instanceID string,
) (func(context.Context) error, error) {
	memberID := claimed.ID
	if err := m.jailIdentities.Reassign(memberID, instanceID); err != nil {
		return nil, err
	}
	restoreIdentity := func() error { return m.jailIdentities.Reassign(instanceID, memberID) }
	if claimed.Network == nil {
		return func(context.Context) error { return restoreIdentity() }, nil
	}
	pooledNetwork := network.Allocation(*claimed.Network)
	reassigned, err := m.networks.Reassign(ctx, pooledNetwork, instanceID)
	if err != nil {
		return nil, errors.Join(err, annotate("restore template pool member identity", restoreIdentity()))
	}
	claimed.Network = (*instancestore.NetworkAllocation)(&reassigned)
	return func(rollbackCtx context.Context) error {
		_, networkErr := m.networks.Reassign(rollbackCtx, reassigned, memberID)
		return errors.Join(
			annotate("restore template pool member network", networkErr),
			annotate("restore template pool member identity", restoreIdentity()),
		)
	}, nil
}

func (m *Manager) moveClaimedPoolMember(pooled, claimed instancestore.Record) error {
	if err := instancestore.CommitIn(m.paths, pooled.ID, claimed); err != nil {
		return fmt.Errorf("record template pool claim: %w", err)
	}
	if err := m.launcher.MoveInstanceDirectory(pooled.ID, claimed.ID); err != nil {
		return errors.Join(err, annotate("restore template pool member record", instancestore.CommitIn(m.paths, pooled.ID, pooled)))
	}
	return nil
}

func (m *Manager) destroyPoolMember(ctx context.Context, memberID string) error {
	return m.Destroy(context.WithoutCancel(ctx), memberID)
}

func (m *Manager) completeInterruptedPoolClaim(directoryID string, metadata instancestore.Record) error {
	if metadata.ID == directoryID || metadata.VMMSlot != directoryID {
		return nil
	}
	if err := m.launcher.MoveInstanceDirectory(directoryID, metadata.ID); err != nil {
		return fmt.Errorf("complete interrupted template pool claim: %w", err)
	}
	return nil
}

func (m *Manager) discardInterruptedPoolMember(ctx context.Context, metadata instancestore.Record) error {
	if err := cloudhypervisor.Kill(ctx, m.logger, m.launcher.VM(vmSpec(metadata)).Process(ctx)); err != nil {
		return fmt.Errorf("stop template pool member VMM: %w", err)
	}
	return errors.Join(
		annotate("release template pool member network", m.releaseNetwork(ctx, metadata)),
		annotate("remove template pool member state", m.removeInstanceStateDirectories(metadata.ID)),
	)
}
