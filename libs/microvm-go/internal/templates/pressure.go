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

package templates

import (
	"context"
	"math"
	"time"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
)

const (
	diskPressureInterval = 30 * time.Second
	cacheMinimumAge      = 2 * time.Minute
	percent              = 100
)

type DiskPressure struct {
	HighUsagePercent uint64
	LowUsagePercent  uint64
}

func (c *Cache) SuperviseDiskPressure(ctx context.Context) {
	c.removeUnreachableImages(ctx)
	ticker := time.NewTicker(diskPressureInterval)
	defer ticker.Stop()
	for {
		c.relieveDiskPressure(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (c *Cache) FreeSpace(ctx context.Context) ([]diskusage.Reclaimed, error) {
	unreachable, err := c.images.RemoveUnreachable(ctx)
	if err != nil {
		return unreachable, err
	}
	evicted, err := c.evictUntil(ctx, math.MaxInt64, evictionPolicy{usedBefore: time.Now().Add(-cacheMinimumAge)})
	c.admission.RequestSample()
	return append(unreachable, evicted...), err
}

func (c *Cache) removeUnreachableImages(ctx context.Context) {
	removed, err := c.images.RemoveUnreachable(ctx)
	if err != nil && ctx.Err() == nil {
		c.logger.WarnContext(ctx, "could not remove cached images the current image layout cannot reach", "error", err)
	}
	if len(removed) > 0 {
		c.admission.RequestSample()
		c.logger.InfoContext(ctx, "removed cached images the current image layout cannot reach",
			"images", len(removed), "bytes", reclaimedBytes(removed))
	}
}

func (c *Cache) relieveDiskPressure(ctx context.Context) {
	if !c.images.WantsDeclared() {
		return
	}
	available, total, err := admission.FilesystemSpace(c.paths.DataDir())
	if err != nil || total == 0 {
		c.logger.WarnContext(ctx, "could not read the machine disk usage for cache eviction", "error", err)
		return
	}
	used := total - min(available, total)
	usage := float64(used) * percent / float64(total)
	if used*percent < c.diskPressure.HighUsagePercent*total {
		if c.pressured.Swap(false) {
			c.logger.InfoContext(ctx, "machine disk usage is back under the cache eviction threshold", "usage_percent", usage)
			c.retryQueuedSeeds()
		}
		return
	}
	wanted := int64(used - c.diskPressure.LowUsagePercent*total/percent)
	evicted, err := c.evictUntil(ctx, wanted, evictionPolicy{usedBefore: time.Now().Add(-cacheMinimumAge), keepRetained: true})
	freed := reclaimedBytes(evicted)
	if len(evicted) > 0 {
		c.admission.RequestSample()
		c.logger.InfoContext(ctx, "evicted cached data to relieve machine disk pressure",
			"usage_percent", usage, "high_percent", c.diskPressure.HighUsagePercent, "low_percent", c.diskPressure.LowUsagePercent,
			"wanted_bytes", wanted, "freed_bytes", freed, "items", len(evicted))
	}
	if err != nil && ctx.Err() == nil {
		c.logger.WarnContext(ctx, "could not evict cached data under machine disk pressure", "error", err)
	}
	if freed >= wanted {
		return
	}
	if !c.pressured.Swap(true) {
		c.logger.WarnContext(ctx, "machine disk usage stays above the cache eviction threshold with no more cached data to evict; "+
			"no runtime template is prepared until it drops",
			"usage_percent", usage, "high_percent", c.diskPressure.HighUsagePercent, "freed_bytes", freed, "wanted_bytes", wanted)
	}
}

func (c *Cache) retryQueuedSeeds() {
	select {
	case c.queued <- struct{}{}:
	default:
	}
}

func reclaimedBytes(reclaimed []diskusage.Reclaimed) int64 {
	var total int64
	for _, item := range reclaimed {
		total += item.Bytes
	}
	return total
}
