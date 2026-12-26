// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"context"
	"slices"
)

func (store *Store) collectLogged(ctx context.Context) {
	if err := store.collect(ctx); err != nil && ctx.Err() == nil {
		store.log.WarnContext(ctx, "Snapshot collection failed", "error", err)
	}
}

func (store *Store) collect(ctx context.Context) error {
	if err := store.forgetMissing(ctx); err != nil {
		return err
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	if store.applied {
		store.runtime.SetWantedImages(store.wantedLocked())
	}
	return nil
}

func (store *Store) forgetMissing(ctx context.Context) error {
	for _, ref := range store.presentRefs() {
		if err := store.forgetIfGone(ctx, ref); err != nil {
			if ctxErr := ctx.Err(); ctxErr != nil {
				return ctxErr
			}
			store.log.ErrorContext(ctx, "Could not check a recorded snapshot", "ref", ref, "error", err)
		}
	}
	return nil
}

func (store *Store) presentRefs() []string {
	store.mu.Lock()
	defer store.mu.Unlock()
	refs := make([]string, 0, len(store.entries))
	for ref, current := range store.entries {
		if current.present() && store.busy[ref] == nil {
			refs = append(refs, ref)
		}
	}
	return refs
}

func (store *Store) wantedLocked() []string {
	wanted := make([]string, 0, len(store.desired)+len(store.demands)+len(store.busy))
	for ref := range store.desired {
		wanted = append(wanted, ref)
	}
	for ref := range store.demands {
		wanted = append(wanted, ref)
	}
	for ref := range store.busy {
		wanted = append(wanted, ref)
	}
	slices.Sort(wanted)
	return slices.Compact(wanted)
}
