// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"context"
	"time"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (store *Store) Apply(revision int64, snapshots []apiclient.DesiredSnapshot) {
	desired := make(map[string]*apiclient.DesiredSnapshot, len(snapshots))
	for index := range snapshots {
		desired[snapshots[index].Ref] = &snapshots[index]
	}
	store.mu.Lock()
	store.desired, store.revision, store.applied = desired, revision, true
	store.mu.Unlock()
	store.signal()
}

func (store *Store) converge(ctx context.Context) time.Duration {
	store.mu.Lock()
	defer store.mu.Unlock()
	if store.runCtx == nil {
		return collectionInterval
	}
	now := time.Now()
	nextRetry := collectionInterval
	for ref, desired := range store.desired {
		if store.busy[ref] != nil {
			continue
		}
		current := store.entries[ref]
		switch {
		case current.present():
			store.prepareTemplateLocked(ctx, ref, current, desired)
		case isLocal(desired):
		case store.pressure && prewarmed(desired):
		case current != nil && now.Before(current.retryAt):
			nextRetry = min(nextRetry, current.retryAt.Sub(now))
		default:
			store.startPullLocked(ctx, ref, pullSource{registryID: registryID(desired)})
		}
	}
	store.forgetUndesiredFailuresLocked()
	store.retainTemplatesLocked()
	return nextRetry
}

func (store *Store) prepareTemplateLocked(ctx context.Context, ref string, current *entry, desired *apiclient.DesiredSnapshot) {
	preparation := desired.Template
	now := time.Now()
	if preparation == nil || now.Before(current.retryAt) {
		return
	}
	if templateMatches(current.record.Template, preparation) && now.Sub(current.templateVerifiedAt) < collectionInterval {
		return
	}
	work := newTask(taskTemplate)
	store.busy[ref] = work
	store.startTask(func() { store.runTemplate(ctx, ref, preparation, work) })
}

func (store *Store) retainTemplatesLocked() {
	if !store.applied {
		return
	}
	keys := make([]string, 0, len(store.desired))
	for ref, desired := range store.desired {
		current := store.entries[ref]
		if !current.present() || desired.Template == nil || !templateMatches(current.record.Template, desired.Template) {
			continue
		}
		if key := templateKey(current.record.Template); key != "" {
			keys = append(keys, key)
		}
	}
	store.runtime.RetainTemplates(keys)
}

func (store *Store) forgetUndesiredFailuresLocked() {
	for ref, current := range store.entries {
		if current.present() || store.busy[ref] != nil || store.desired[ref] != nil || store.demands[ref] > 0 {
			continue
		}
		delete(store.entries, ref)
	}
}

func prewarmed(desired *apiclient.DesiredSnapshot) bool {
	return desired.Retention == apiclient.SnapshotRetentionPrewarm
}

func (store *Store) desiredDigest(ref string) string {
	store.mu.Lock()
	defer store.mu.Unlock()
	if desired := store.desired[ref]; desired != nil {
		return workload.Optional(desired.Digest)
	}
	return ""
}

func isLocal(desired *apiclient.DesiredSnapshot) bool {
	return desired != nil && desired.Local != nil
}

func registryID(desired *apiclient.DesiredSnapshot) string {
	if desired == nil || desired.Registry == nil || desired.Registry.RegistryId == nil {
		return ""
	}
	return desired.Registry.RegistryId.String()
}

func templateKey(template *apiclient.PreparedTemplate) string {
	if template == nil {
		return ""
	}
	return template.Key
}

func (store *Store) startTask(work func()) {
	store.tasks.Go(work)
}
