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
	storage configuration.Storage
	gate    *sync.RWMutex
	logger  *slog.Logger
}

func New(storageConfiguration configuration.Storage, gate *sync.RWMutex, logger *slog.Logger) *Janitor {
	return &Janitor{storage: storageConfiguration, gate: gate, logger: logger}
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
	candidates := evictionCandidates(caches, time.Now())
	if !janitor.gate.TryLock() {
		janitor.logger.InfoContext(ctx, "Build cache sweep deferred while registry writes are in flight")
		return
	}
	defer janitor.gate.Unlock()
	removed, err := removeStaleCaches(ctx, opened, candidates)
	if err != nil {
		janitor.logger.WarnContext(ctx, "Build cache sweep failed", "repositories_removed", removed, "error", err)
		return
	}
	janitor.logger.InfoContext(ctx, "Build cache sweep finished", "repositories_removed", removed)
}

func removeStaleCaches(ctx context.Context, opened registrystore.Store, candidates []cacheEntry) (int, error) {
	vacuum := storage.NewVacuum(ctx, opened.Driver)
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
