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
	"time"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
)

func (c *Cache) ReserveDisk(ctx context.Context, id string, resources admission.Resources) (*admission.Reservation, error) {
	c.ReclaimDisk(ctx, resources.DiskGiB)
	return c.admission.Reserve(ctx, id, resources)
}

type evictionPolicy struct {
	usedBefore      time.Time
	keepRetained    bool
	protectedKeyIDs []string
}

func (policy evictionPolicy) spares(lastUsed time.Time) bool {
	return !policy.usedBefore.IsZero() && lastUsed.After(policy.usedBefore)
}

func (c *Cache) ReclaimDisk(ctx context.Context, diskGiB int64, protectedKeyIDs ...string) {
	policy := evictionPolicy{protectedKeyIDs: protectedKeyIDs}
	for c.admission.Available().DiskGiB < diskGiB {
		_, evicted, err := c.evictForDisk(ctx, policy)
		if err != nil && ctx.Err() == nil {
			c.logger.WarnContext(ctx, "could not evict a runtime template for disk capacity", "error", err)
		}
		if !evicted {
			return
		}
		if sampleErr := c.admission.SampleDisk(); sampleErr != nil {
			c.logger.WarnContext(ctx, "could not resample machine support disk usage", "error", sampleErr)
			return
		}
		if err != nil {
			return
		}
	}
}

func (c *Cache) evictUntil(ctx context.Context, wantedBytes int64, policy evictionPolicy) ([]diskusage.Reclaimed, error) {
	var reclaimed []diskusage.Reclaimed
	for freed := int64(0); freed < wantedBytes; {
		item, evicted, err := c.evictForDisk(ctx, policy)
		if evicted {
			reclaimed = append(reclaimed, item)
			freed += item.Bytes
		}
		if err != nil || !evicted {
			return reclaimed, err
		}
	}
	return reclaimed, nil
}

func (c *Cache) evictForDisk(ctx context.Context, policy evictionPolicy) (diskusage.Reclaimed, bool, error) {
	reclaimed, evicted, err := c.images.EvictLeastRecentlyUsed(ctx, policy.usedBefore)
	if err != nil {
		c.logger.WarnContext(ctx, "could not evict a cached image for disk capacity", "error", err)
	}
	if evicted {
		return reclaimed, true, nil
	}
	reclaimed, evicted, err = c.evictBuildCache(ctx, policy.usedBefore)
	if err != nil {
		c.logger.WarnContext(ctx, "could not evict an organization build cache for disk capacity", "error", err)
	}
	if evicted {
		return reclaimed, true, nil
	}
	return c.evictLeastRecentlyUsed(ctx, policy)
}
