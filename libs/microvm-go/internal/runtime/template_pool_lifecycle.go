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
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/internal/template"
	"github.com/snapflowio/microvm-go/types"
)

func isPoolMember(metadata state.InstanceMetadata) bool {
	return metadata.TemplatePool != ""
}

func (b *Backend) fillTemplatePools(ctx context.Context) {
	if !b.templatePool.enabled() {
		return
	}
	for {
		released := b.admission.Released()
		for b.fillTemplatePool(ctx) {
		}
		select {
		case <-ctx.Done():
			return
		case <-released:
		case <-b.templatePool.changed:
		}
	}
}

func (b *Backend) fillTemplatePool(ctx context.Context) bool {
	if ctx.Err() != nil || !b.admission.Idle() {
		return false
	}
	for _, candidate := range b.templatePool.unfilled() {
		if !b.admission.Fits(b.templateResources(candidate.key)) {
			continue
		}
		seedID, err := b.templates.StoredSeed(ctx, candidate.keyID, candidate.key)
		if errors.Is(err, template.ErrNotPrepared) {
			continue
		}
		if err != nil {
			slog.WarnContext(ctx, "could not inspect a runtime template for its pool", "template_key", candidate.keyID, "error", err)
			b.templatePool.withdraw(candidate.keyID)
			continue
		}
		return b.addTemplatePoolMember(ctx, candidate.keyID, candidate.key, seedID)
	}
	return false
}

func (b *Backend) addTemplatePoolMember(ctx context.Context, keyID string, key template.Key, seedID string) bool {
	startedAt := time.Now()
	member, err := b.prepareTemplatePoolMember(ctx, keyID, key, seedID)
	if err != nil {
		var insufficient *admission.InsufficientError
		if !errors.As(err, &insufficient) {
			b.templatePool.withdraw(keyID)
		}
		slog.WarnContext(ctx, "could not fill the runtime template pool", "template_key", keyID, "error", err)
		return false
	}
	b.admission.BeginPreemptible(member.id, func() { b.reclaimPoolMember(ctx, member.id) })
	if !b.templatePool.add(keyID, member) {
		b.admission.EndPreemptible(member.id)
		b.discardPoolMember(ctx, member.id)
		return false
	}
	slog.InfoContext(ctx, "runtime template pool member ready",
		"template_key", keyID,
		"instance_id", member.id,
		"total_ms", time.Since(startedAt).Milliseconds(),
	)
	return true
}

func (b *Backend) templateResources(key template.Key) admission.Resources {
	resources := requestedResources(key.CPUVCPUs, key.MemoryGiB, key.StorageGiB, 0)
	if b.networks.Capacity() > 0 {
		resources.NetworkSlots = 1
	}
	return resources
}

func (b *Backend) prepareTemplatePoolMember(ctx context.Context, keyID string, key template.Key, seedID string) (pooledVM, error) {
	memberID := uuid.NewString()
	target := types.ForkRequest{ID: memberID, AssignmentGeneration: templateSeedGeneration}
	if err := b.forkTemplate(ctx, keyID, key, seedID, target, forkOptions{availableCapacity: true}); err != nil {
		return pooledVM{}, err
	}
	process, err := b.restorePoolMember(ctx, keyID, memberID)
	if err != nil {
		return pooledVM{}, errors.Join(err, resourcecleanup.Wrap("discard unfinished template pool member", b.destroyPoolMember(ctx, memberID)))
	}
	return pooledVM{id: memberID, process: process}, nil
}

func (b *Backend) restorePoolMember(ctx context.Context, keyID, memberID string) (hypervisor.Process, error) {
	guard, err := b.lifecycle.Lock(ctx, memberID)
	if err != nil {
		return hypervisor.Process{}, fmt.Errorf("lock template pool member: %w", err)
	}
	defer guard.Release()
	metadata, err := b.readInstance(memberID)
	if err != nil {
		return hypervisor.Process{}, err
	}
	metadata.TemplateKey = keyID
	metadata.TemplatePool = keyID
	if err := b.validateStandbyRestore(ctx, metadata); err != nil {
		return hypervisor.Process{}, err
	}
	if err := b.gateSnapshotWriter(ctx, &metadata, restoreKindTemplate); err != nil {
		return hypervisor.Process{}, err
	}
	reservation, err := b.reserveAvailableResources(ctx, memberID, activeInstanceResources(metadata))
	if err != nil {
		return hypervisor.Process{}, err
	}
	defer reservation.Finish()
	attempt := &restoreAttempt{metadata: metadata, kind: restoreKindTemplate, snapshotDir: b.paths.InstanceLatestSnapshot(memberID)}
	if err := b.validateStandbySnapshot(attempt.metadata, attempt.snapshotDir); err != nil {
		return hypervisor.Process{}, err
	}
	if err := b.beginRestore(ctx, attempt); err != nil {
		return hypervisor.Process{}, err
	}
	timings := restoreTimings{startedAt: time.Now()}
	if err := b.launchRestore(ctx, attempt, &timings); err != nil {
		return hypervisor.Process{}, err
	}
	if err := hypervisor.WritePID(b.paths.InstancePID(memberID), attempt.process); err != nil {
		return hypervisor.Process{}, fmt.Errorf("write template pool member VMM pid: %w", err)
	}
	attempt.metadata.PID = attempt.process.PID
	attempt.metadata.VMMVersion = b.vmmBinaries.Version()
	if err := b.persistSessionRuntimeState(&attempt.metadata, types.RuntimeStatePaused); err != nil {
		return hypervisor.Process{}, fmt.Errorf("persist template pool member: %w", err)
	}
	return attempt.process, nil
}

func (b *Backend) claimPooledTemplate(ctx context.Context, keyID string, request types.CreateRequest, timings *templateTimings) (bool, error) {
	if err := applyTemplateTargetRequest(&state.InstanceMetadata{}, keyID, request); err != nil {
		return false, err
	}
	member, found := b.templatePool.take(keyID)
	if !found {
		return false, nil
	}
	b.templatePool.signal()
	if !b.admission.WithdrawPreemptible(member.id) {
		return false, nil
	}
	err := b.claimPoolMember(ctx, keyID, member, request, timings)
	if err == nil {
		return true, nil
	}
	var unavailable *templateUnavailableError
	if ctx.Err() == nil && errors.As(err, &unavailable) {
		slog.WarnContext(ctx, "pooled runtime template VM was unusable; forking the template", "instance_id", request.ID, "template_key", keyID, "error", err)
		return false, nil
	}
	return false, err
}

func (b *Backend) claimPoolMember(
	ctx context.Context,
	keyID string,
	member pooledVM,
	request types.CreateRequest,
	timings *templateTimings,
) error {
	guard, err := b.lifecycle.LockMany(ctx, member.id, request.ID)
	if err != nil {
		return errors.Join(fmt.Errorf("lock template pool claim: %w", err), b.destroyPoolMember(ctx, member.id))
	}
	claimed, err := b.commitPoolClaim(ctx, keyID, member, request)
	if err != nil {
		guard.Release()
		return templateUnavailable(errors.Join(err, resourcecleanup.Wrap("discard unusable template pool member", b.destroyPoolMember(ctx, member.id))))
	}
	timings.forkReadyAt = timings.seedReadyAt
	timings.targetConfiguredAt = time.Now()
	attempt := &restoreAttempt{
		metadata:    claimed,
		kind:        restoreKindTemplate,
		snapshotDir: b.paths.InstanceLatestSnapshot(claimed.ID),
		process:     member.process,
	}
	resumeErr := b.resumeClaimedPoolMember(ctx, attempt, request)
	guard.Release()
	if resumeErr == nil {
		return nil
	}
	failure := errors.Join(fmt.Errorf("resume pooled runtime template VM: %w", resumeErr), b.cleanupTemplateTarget(ctx, claimed.ID))
	if attempt.initializationStarted {
		return failure
	}
	return templateUnavailable(failure)
}

func (b *Backend) resumeClaimedPoolMember(ctx context.Context, attempt *restoreAttempt, request types.CreateRequest) error {
	policy, err := instanceEgressPolicy(attempt.metadata)
	if err != nil {
		return err
	}
	if err := b.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(attempt.metadata, policy)); err != nil {
		return fmt.Errorf("apply instance egress policy: %w", err)
	}
	timings := restoreTimings{startedAt: time.Now()}
	initialization := templateWorkloadInitialization(attempt.metadata, request)
	return b.resumeRestored(ctx, attempt, types.StartOptions{Initialization: initialization}, &timings)
}

func (b *Backend) commitPoolClaim(ctx context.Context, keyID string, member pooledVM, request types.CreateRequest) (state.InstanceMetadata, error) {
	pooled, err := b.readInstance(member.id)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	if pooled.TemplatePool != keyID || pooled.State != types.RuntimeStatePaused || !member.process.Running() {
		return state.InstanceMetadata{}, fmt.Errorf("template pool member %s is no longer a paused VM of template %s", member.id, keyID)
	}
	claimed := pooled
	if err := applyTemplateTargetRequest(&claimed, keyID, request); err != nil {
		return state.InstanceMetadata{}, err
	}
	rollback, err := b.reassignPoolMemberResources(ctx, &claimed, request.ID)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	claimed.ID = request.ID
	claimed.VMMSlot = member.id
	claimed.CreatedAt = time.Now().UTC()
	claimed.State = types.RuntimeStateRestoring
	b.finalizeForkPaths(&claimed)
	if err := b.moveClaimedPoolMember(pooled, claimed); err != nil {
		return state.InstanceMetadata{}, errors.Join(err, rollback(context.WithoutCancel(ctx)))
	}
	b.admission.Set(claimed.ID, instanceAllocation(claimed))
	b.admission.Remove(member.id)
	return claimed, nil
}

func (b *Backend) reassignPoolMemberResources(
	ctx context.Context,
	claimed *state.InstanceMetadata,
	instanceID string,
) (func(context.Context) error, error) {
	memberID := claimed.ID
	if err := b.jailIdentities.Reassign(memberID, instanceID); err != nil {
		return nil, err
	}
	restoreIdentity := func() error { return b.jailIdentities.Reassign(instanceID, memberID) }
	if claimed.Network == nil {
		return func(context.Context) error { return restoreIdentity() }, nil
	}
	pooledNetwork := *claimed.Network
	reassigned, err := b.networks.Reassign(ctx, pooledNetwork, instanceID)
	if err != nil {
		return nil, errors.Join(err, resourcecleanup.Wrap("restore template pool member identity", restoreIdentity()))
	}
	claimed.Network = &reassigned
	return func(rollbackCtx context.Context) error {
		_, networkErr := b.networks.Reassign(rollbackCtx, reassigned, memberID)
		return errors.Join(
			resourcecleanup.Wrap("restore template pool member network", networkErr),
			resourcecleanup.Wrap("restore template pool member identity", restoreIdentity()),
		)
	}, nil
}

func (b *Backend) moveClaimedPoolMember(pooled, claimed state.InstanceMetadata) error {
	if err := state.CommitInstanceMetadataIn(b.paths, pooled.ID, claimed); err != nil {
		return fmt.Errorf("record template pool claim: %w", err)
	}
	if err := renameInstanceDirectory(b.paths.InstanceDir(pooled.ID), b.paths.InstanceDir(claimed.ID)); err != nil {
		return errors.Join(err, resourcecleanup.Wrap("restore template pool member record", state.CommitInstanceMetadataIn(b.paths, pooled.ID, pooled)))
	}
	return nil
}

func (b *Backend) reclaimPoolMember(ctx context.Context, memberID string) {
	b.background.Go(func() {
		defer b.admission.EndPreemptible(memberID)
		b.templatePool.remove(memberID)
		if err := b.destroyPoolMember(ctx, memberID); err != nil {
			slog.WarnContext(ctx, "could not reclaim a runtime template pool member", "instance_id", memberID, "error", err)
		}
	})
}

func (b *Backend) discardTemplatePool(ctx context.Context, keyID string) {
	for _, member := range b.templatePool.forget(keyID) {
		if b.admission.WithdrawPreemptible(member.id) {
			b.discardPoolMember(ctx, member.id)
		}
	}
}

func (b *Backend) drainTemplatePool(ctx context.Context) error {
	var destroyed sync.WaitGroup
	var failures []error
	var failuresMu sync.Mutex
	for _, member := range b.templatePool.drain() {
		if !b.admission.WithdrawPreemptible(member.id) {
			continue
		}
		destroyed.Go(func() {
			if err := b.Destroy(ctx, member.id); err != nil {
				failuresMu.Lock()
				failures = append(failures, fmt.Errorf("destroy runtime template pool member %s: %w", member.id, err))
				failuresMu.Unlock()
			}
		})
	}
	destroyed.Wait()
	return errors.Join(failures...)
}

func (b *Backend) discardPoolMember(ctx context.Context, memberID string) {
	if err := b.destroyPoolMember(ctx, memberID); err != nil {
		slog.WarnContext(ctx, "could not discard a runtime template pool member", "instance_id", memberID, "error", err)
	}
}

func (b *Backend) destroyPoolMember(ctx context.Context, memberID string) error {
	return b.Destroy(context.WithoutCancel(ctx), memberID)
}

func (b *Backend) completeInterruptedPoolClaim(directoryID string, metadata state.InstanceMetadata) error {
	if metadata.ID == directoryID || metadata.VMMSlot != directoryID {
		return nil
	}
	if err := renameInstanceDirectory(b.paths.InstanceDir(directoryID), b.paths.InstanceDir(metadata.ID)); err != nil {
		return fmt.Errorf("complete interrupted template pool claim: %w", err)
	}
	return nil
}

func (b *Backend) discardInterruptedPoolMember(ctx context.Context, metadata state.InstanceMetadata) error {
	if err := hypervisor.Kill(b.runningProcess(ctx, metadata)); err != nil {
		return fmt.Errorf("stop template pool member VMM: %w", err)
	}
	return errors.Join(
		resourcecleanup.Wrap("release template pool member network", b.releaseNetwork(ctx, metadata)),
		resourcecleanup.Wrap("remove template pool member state", b.removeInstanceStateDirectories(metadata.ID)),
	)
}
