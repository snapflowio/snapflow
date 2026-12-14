// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package buildcache

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/distribution/distribution/v3/configuration"
	"github.com/distribution/distribution/v3/registry/storage"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

type Janitor struct {
	storage     configuration.Storage
	gate        *sync.RWMutex
	gracePeriod time.Duration
	logger      *slog.Logger
}

func New(storageConfiguration configuration.Storage, gate *sync.RWMutex, gracePeriod time.Duration, logger *slog.Logger) *Janitor {
	return &Janitor{storage: storageConfiguration, gate: gate, gracePeriod: gracePeriod, logger: logger}
}

func (janitor *Janitor) Run(ctx context.Context) error {
	opened, err := registrystore.Open(ctx, janitor.storage)
	if err != nil {
		return err
	}
	ticker := time.NewTicker(SweepInterval)
	defer ticker.Stop()
	for {
		janitor.sweepAndReport(ctx, opened)
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (janitor *Janitor) sweepAndReport(ctx context.Context, opened registrystore.Store) {
	caches, err := listCaches(ctx, opened)
	if err != nil {
		janitor.logger.WarnContext(ctx, "Build cache sweep failed", "error", err)
		return
	}
	now := time.Now()
	candidates := evictionCandidates(caches, now)
	if !janitor.gate.TryLock() {
		janitor.logger.InfoContext(ctx, "Build cache sweep deferred while registry writes are in flight")
		return
	}
	defer janitor.gate.Unlock()
	sweepContext, cancel := context.WithTimeout(ctx, registrystore.MaximumLockedPhaseDuration)
	defer cancel()
	vacuum := storage.NewVacuum(sweepContext, opened.Driver)
	removed, err := removeStaleCaches(sweepContext, opened, vacuum, candidates)
	if err != nil {
		janitor.logger.WarnContext(ctx, "Build cache sweep failed", "repositories_removed", removed, "error", err)
		return
	}
	pruned, err := pruneSupersededManifests(sweepContext, opened, vacuum, retainedCaches(caches, candidates), now.Add(-janitor.gracePeriod))
	if err != nil {
		janitor.logger.WarnContext(ctx, "Build cache sweep failed", "repositories_removed", removed, "manifests_pruned", pruned, "error", err)
		return
	}
	janitor.logger.InfoContext(ctx, "Build cache sweep finished", "repositories_removed", removed, "manifests_pruned", pruned)
}

func removeStaleCaches(ctx context.Context, opened registrystore.Store, vacuum storage.Vacuum, candidates []cacheEntry) (int, error) {
	removed := 0
	for _, candidate := range candidates {
		lastUsed, err := cacheLastUsed(ctx, opened.Driver, candidate.repository)
		if err != nil {
			return removed, err
		}
		if !lastUsed.Equal(candidate.lastUsed) {
			continue
		}
		if err := vacuum.RemoveRepository(candidate.repository); err != nil {
			return removed, fmt.Errorf("remove build cache %s: %w", candidate.repository, err)
		}
		removed++
	}
	return removed, nil
}

func retainedCaches(caches, candidates []cacheEntry) []cacheEntry {
	evicted := make(map[string]struct{}, len(candidates))
	for _, candidate := range candidates {
		evicted[candidate.repository] = struct{}{}
	}
	var retained []cacheEntry
	for _, cache := range caches {
		if _, gone := evicted[cache.repository]; !gone {
			retained = append(retained, cache)
		}
	}
	return retained
}
