// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package garbage

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"time"

	"github.com/distribution/distribution/v3/configuration"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

const quietWritesWait = 5 * time.Minute

var errWritesInFlight = errors.New(
	"registry writes were in flight for the whole wait; collection is left to the next run",
)

type Collector struct {
	storage  configuration.Storage
	gate     *registrystore.WriteGate
	schedule Schedule
	logger   *slog.Logger
}

type report struct {
	blobs      int
	bytes      int64
	layerLinks int
	locked     time.Duration
}

type garbage struct {
	links   []layerLink
	orphans []orphan
}

func New(storageConfiguration configuration.Storage, gate *registrystore.WriteGate, schedule Schedule, logger *slog.Logger) *Collector {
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
		collector.collectAndReport(ctx, opened)
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (collector *Collector) collectAndReport(ctx context.Context, opened registrystore.Store) {
	started := time.Now()
	collected, err := collector.collect(ctx, opened, started.Add(-collector.schedule.GracePeriod))
	attributes := []any{
		"blobs_removed", collected.blobs,
		"bytes_freed", collected.bytes,
		"layer_links_removed", collected.layerLinks,
		"duration", time.Since(started),
		"writes_blocked", collected.locked,
	}
	if err != nil {
		collector.logger.ErrorContext(ctx, "Registry garbage collection failed", append(attributes, "error", err)...)
		return
	}
	collector.logger.InfoContext(ctx, "Registry garbage collection finished", attributes...)
}

func (collector *Collector) collect(ctx context.Context, opened registrystore.Store, cutoff time.Time) (report, error) {
	if empty, err := opened.Empty(ctx); empty || err != nil {
		return report{}, err
	}
	collector.gate.TrackChanges()
	defer collector.gate.StopTracking()
	marked, err := mark(ctx, opened, cutoff)
	if err != nil {
		return report{}, err
	}
	orphans, err := findOrphans(ctx, opened, marked.blobs, cutoff)
	if err != nil || (len(orphans) == 0 && len(marked.staleLinks) == 0) {
		return report{}, err
	}
	if err := collector.lock(ctx); err != nil {
		return report{}, err
	}
	defer collector.gate.Unlock()
	locked := time.Now()
	collected, err := sweep(ctx, opened, garbage{links: marked.staleLinks, orphans: orphans}, collector.gate.TakeChanges(), cutoff)
	collected.locked = time.Since(locked)
	return collected, err
}

func (collector *Collector) lock(ctx context.Context) error {
	waiting, cancel := context.WithTimeout(ctx, quietWritesWait)
	defer cancel()
	err := collector.gate.Lock(waiting)
	if err != nil && ctx.Err() == nil {
		return errWritesInFlight
	}
	return err
}

func sweep(ctx context.Context, opened registrystore.Store, found garbage, changed []string, cutoff time.Time) (report, error) {
	ctx, cancel := context.WithTimeout(ctx, registrystore.MaximumLockedPhaseDuration)
	defer cancel()
	refreshed := marks{blobs: make(registrystore.DigestSet)}
	for _, name := range changed {
		if err := refreshed.markRepository(ctx, opened, name, cutoff); err != nil {
			return report{}, err
		}
	}
	staleLinks := append(slices.DeleteFunc(found.links, func(link layerLink) bool {
		return slices.Contains(changed, link.repository)
	}), refreshed.staleLinks...)
	links, err := removeLayerLinks(ctx, opened, staleLinks)
	if err != nil {
		return report{layerLinks: links}, err
	}
	blobs, bytes, err := removeOrphans(ctx, opened, slices.DeleteFunc(found.orphans, func(candidate orphan) bool {
		return refreshed.blobs.Has(candidate.blob)
	}))
	return report{blobs: blobs, bytes: bytes, layerLinks: links}, err
}
