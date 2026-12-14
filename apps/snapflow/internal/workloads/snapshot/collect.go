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
	"strings"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
)

type candidate struct {
	ref           string
	unwantedSince time.Time
}

func (store *Store) collectLogged(ctx context.Context) {
	if err := store.collect(ctx); err != nil && ctx.Err() == nil {
		store.log.WarnContext(ctx, "Snapshot garbage collection failed", "error", err)
	}
}

func (store *Store) collect(ctx context.Context) error {
	inUse, err := store.inUse(ctx)
	if err != nil {
		return err
	}
	if err := store.forgetMissing(ctx); err != nil {
		return err
	}
	store.mu.Lock()
	if !store.applied {
		store.mu.Unlock()
		return nil
	}
	changed, candidates := store.markUnwantedLocked(inUse, time.Now())
	store.mu.Unlock()
	for _, record := range changed {
		if err := store.records.SaveSnapshotRecord(ctx, record); err != nil {
			return err
		}
	}
	return store.removeCandidates(ctx, inUse, candidates)
}

func (store *Store) inUse(ctx context.Context) (map[string]bool, error) {
	inventory, err := store.runtime.Inventory(ctx)
	if err != nil {
		return nil, fmt.Errorf("inspect runtimes holding snapshots: %w", err)
	}
	inUse := make(map[string]bool, len(inventory))
	for index := range inventory {
		if image := strings.TrimSpace(inventory[index].Image); image != "" {
			inUse[image] = true
		}
	}
	return inUse, nil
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

func (store *Store) markUnwantedLocked(inUse map[string]bool, now time.Time) ([]state.SnapshotRecord, []candidate) {
	var changed []state.SnapshotRecord
	var unwanted []candidate
	for ref, current := range store.entries {
		if !current.present() {
			continue
		}
		protected := store.protectedLocked(ref, inUse)
		if markUnwanted(current, protected, now) {
			changed = append(changed, current.record)
		}
		if !protected {
			unwanted = append(unwanted, candidate{ref: ref, unwantedSince: current.record.UnwantedSince})
		}
	}
	slices.SortFunc(unwanted, func(left, right candidate) int {
		return left.unwantedSince.Compare(right.unwantedSince)
	})
	return changed, unwanted
}

func markUnwanted(current *entry, protected bool, now time.Time) bool {
	switch {
	case protected && !current.record.UnwantedSince.IsZero():
		current.record.UnwantedSince = time.Time{}
	case !protected && current.record.UnwantedSince.IsZero():
		current.record.UnwantedSince = now
	default:
		return false
	}
	return true
}

func (store *Store) protectedLocked(ref string, inUse map[string]bool) bool {
	return store.desired[ref] != nil || inUse[ref] || store.demands[ref] > 0 || store.busy[ref] != nil
}

func (store *Store) removeCandidates(ctx context.Context, inUse map[string]bool, candidates []candidate) error {
	pressure, err := store.collectionPressure(ctx, collectionHighThresholdPercent)
	if err != nil {
		return err
	}
	var errs []error
	for _, target := range candidates {
		if !pressure {
			break
		}
		if err := store.remove(ctx, target, inUse); err != nil {
			errs = append(errs, err)
			continue
		}
		aboveLow, err := store.collectionPressure(ctx, collectionLowThresholdPercent)
		if err != nil {
			return errors.Join(append(errs, err)...)
		}
		pressure = aboveLow
	}
	return errors.Join(errs...)
}

func (store *Store) collectionPressure(ctx context.Context, threshold float64) (bool, error) {
	if pressure, err := store.underPressure(ctx, threshold); err != nil || pressure {
		return pressure, err
	}
	usage, err := store.offerUsage(ctx)
	if err != nil {
		return false, fmt.Errorf("measure committed offered disk: %w", err)
	}
	return usage >= threshold, nil
}

func (store *Store) underPressure(ctx context.Context, threshold float64) (bool, error) {
	usage, err := store.diskUsage(ctx)
	if err != nil {
		return false, fmt.Errorf("measure snapshot disk usage: %w", err)
	}
	return usage >= threshold, nil
}
