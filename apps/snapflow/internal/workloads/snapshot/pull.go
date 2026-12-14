// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const pullOperation = "pull snapshot"

type pullSource struct {
	registryID string
	demanded   bool
}

func (store *Store) startPullLocked(ctx context.Context, ref string, source pullSource) *task {
	work := newTask(taskPull)
	store.busy[ref] = work
	current := store.entries[ref]
	if current == nil {
		current = &entry{backoff: defaultPullBackoff()}
		store.entries[ref] = current
	}
	current.state = apiclient.SnapshotMachineStatePulling
	current.errorReason = ""
	store.startTask(func() { store.runPull(ctx, ref, source, work) })
	store.requestReport()
	return work
}

func (store *Store) runPull(ctx context.Context, ref string, source pullSource, work *task) {
	err := store.pull(ctx, ref, source, work)
	store.mu.Lock()
	delete(store.busy, ref)
	store.finishPullLocked(ref, err)
	store.mu.Unlock()
	work.err = err
	close(work.done)
	if err != nil && ctx.Err() == nil {
		store.log.Warn("Snapshot pull failed", "ref", ref, "error", err)
	}
	store.requestReport()
	store.signal()
}

func (store *Store) finishPullLocked(ref string, err error) {
	current := store.entries[ref]
	if current == nil {
		return
	}
	if err == nil {
		current.backoff.Reset()
		return
	}
	current.state = apiclient.SnapshotMachineStateFailed
	current.errorReason = workload.BoundedReason(err.Error(), workload.MaximumReasonLength)
	current.retryAt = time.Now().Add(current.backoff.Next())
}

func (store *Store) pull(ctx context.Context, ref string, source pullSource, work *task) error {
	if !source.demanded {
		select {
		case store.background <- struct{}{}:
			defer func() { <-store.background }()
		case <-work.promote:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	if err := store.guardDisk(ctx); err != nil {
		return err
	}
	registry, err := store.credentials(ctx, source)
	if err != nil {
		return &unavailableError{ref: ref, err: err}
	}
	defer clearCredentials(registry)
	if err := store.runtime.PullImage(ctx, ref, registry); err != nil {
		return &unavailableError{ref: ref, err: err}
	}
	info, err := store.runtime.ImageInfo(ctx, ref)
	if err != nil {
		return &unavailableError{ref: ref, err: err}
	}
	if desired := store.desiredDigest(ref); desired != "" && info.Digest != desired {
		mismatch := &digestMismatchError{ref: ref, desired: desired, observed: info.Digest}
		return errors.Join(mismatch, store.runtime.RemoveImage(ctx, ref))
	}
	return store.markPresent(ctx, state.SnapshotRecord{Ref: ref, Digest: info.Digest, SizeBytes: info.SizeBytes})
}

func (store *Store) guardDisk(ctx context.Context) error {
	pressure, err := store.underPressure(ctx, collectionHighThresholdPercent)
	if err != nil {
		return err
	}
	if pressure {
		return microvm.Errorf(
			microvm.CodeInsufficientDisk,
			pullOperation,
			"the snapshot disk is at least %d%% full, so no image is pulled until collection frees space",
			collectionHighThresholdPercent,
		)
	}
	return nil
}

func (store *Store) credentials(ctx context.Context, source pullSource) (*apiclient.Registry, error) {
	if source.registryID == "" {
		return nil, nil
	}
	registry, err := registryCredentials(ctx, store.client, source.registryID)
	if err != nil {
		return nil, fmt.Errorf("fetch credentials of registry %s: %w", source.registryID, err)
	}
	return registry, nil
}

func clearCredentials(registry *apiclient.Registry) {
	if registry != nil {
		registry.Username, registry.Password = nil, nil
	}
}

func (store *Store) markPresent(ctx context.Context, record state.SnapshotRecord) error {
	store.mu.Lock()
	if previous := store.entries[record.Ref]; previous != nil && previous.record.Digest == record.Digest {
		record.Template = previous.record.Template
	}
	store.mu.Unlock()
	if err := store.records.SaveSnapshotRecord(ctx, record); err != nil {
		return err
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	current := store.entries[record.Ref]
	if current == nil {
		current = &entry{backoff: defaultPullBackoff()}
		store.entries[record.Ref] = current
	}
	current.state = apiclient.SnapshotMachineStatePresent
	current.record = record
	current.errorReason = ""
	current.retryAt = time.Now()
	return nil
}

func (store *Store) runTemplate(ctx context.Context, ref string, preparation *apiclient.TemplatePreparation, work *task) {
	changed := false
	key, err := store.runtime.PrepareTemplate(ctx, ref, preparation)
	if err == nil {
		changed, err = store.recordTemplate(ctx, ref, key, preparation)
	}
	store.mu.Lock()
	delete(store.busy, ref)
	if current := store.entries[ref]; current != nil {
		if err == nil {
			current.errorReason = ""
			current.backoff.Reset()
			current.templateVerifiedAt = time.Now()
		} else {
			current.errorReason = workload.BoundedReason(fmt.Sprintf("prepare runtime template: %v", err), workload.MaximumReasonLength)
			current.retryAt = time.Now().Add(current.backoff.Next())
		}
	}
	store.mu.Unlock()
	work.err = err
	close(work.done)
	if err != nil && ctx.Err() == nil {
		store.log.Warn("Snapshot template preparation failed", "ref", ref, "error", err)
	}
	if err != nil || changed {
		store.requestReport()
	}
	store.signal()
}

func (store *Store) recordTemplate(
	ctx context.Context,
	ref, key string,
	preparation *apiclient.TemplatePreparation,
) (bool, error) {
	store.mu.Lock()
	current := store.entries[ref]
	if !current.present() {
		store.mu.Unlock()
		return false, nil
	}
	record := current.record
	store.mu.Unlock()
	if templateMatches(record.Template, preparation) && templateKey(record.Template) == key {
		return false, nil
	}
	previous := templateKey(record.Template)
	record.Template = &apiclient.PreparedTemplate{
		Key: key, CpuQuota: preparation.CpuQuota, MemoryQuota: preparation.MemoryQuota,
		StorageQuota: preparation.StorageQuota, Capabilities: slices.Clone(preparation.Capabilities),
	}
	if err := store.records.SaveSnapshotRecord(ctx, record); err != nil {
		return false, err
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	if current := store.entries[ref]; current.present() {
		current.record = record
	}
	if previous != "" && previous != key {
		store.log.InfoContext(ctx, "Superseded a snapshot template", "ref", ref, "previous", previous, "key", key)
	}
	return true, nil
}
