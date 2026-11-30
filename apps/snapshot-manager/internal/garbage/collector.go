// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package garbage

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/distribution/distribution/v3/configuration"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

type Collector struct {
	storage  configuration.Storage
	gate     *sync.RWMutex
	schedule Schedule
	logger   *slog.Logger
}

type report struct {
	blobs      int
	bytes      int64
	layerLinks int
}

func New(storageConfiguration configuration.Storage, gate *sync.RWMutex, schedule Schedule, logger *slog.Logger) *Collector {
	return &Collector{storage: storageConfiguration, gate: gate, schedule: schedule, logger: logger}
}

func (collector *Collector) Run(ctx context.Context) error {
	opened, err := registrystore.Open(ctx, collector.storage)
	if err != nil {
		return err
	}
	ticker := time.NewTicker(collector.schedule.Interval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
		collector.collectAndReport(ctx, opened)
	}
}

func (collector *Collector) collectAndReport(ctx context.Context, opened registrystore.Store) {
	if !collector.gate.TryLock() {
		collector.logger.InfoContext(ctx, "Registry garbage collection deferred while registry writes are in flight")
		return
	}
	defer collector.gate.Unlock()
	started := time.Now()
	collected, err := collect(ctx, opened, started.Add(-collector.schedule.GracePeriod))
	attributes := []any{
		"blobs_removed", collected.blobs,
		"bytes_freed", collected.bytes,
		"layer_links_removed", collected.layerLinks,
		"duration", time.Since(started),
	}
	if err != nil {
		collector.logger.ErrorContext(ctx, "Registry garbage collection failed", append(attributes, "error", err)...)
		return
	}
	collector.logger.InfoContext(ctx, "Registry garbage collection finished", attributes...)
}

func collect(ctx context.Context, opened registrystore.Store, cutoff time.Time) (report, error) {
	marked, err := mark(ctx, opened, cutoff)
	if err != nil {
		return report{}, err
	}
	links, err := removeLayerLinks(ctx, opened, marked.staleLinks)
	if err != nil {
		return report{layerLinks: links}, err
	}
	blobs, bytes, err := sweepBlobs(ctx, opened, marked.blobs, cutoff)
	return report{blobs: blobs, bytes: bytes, layerLinks: links}, err
}
