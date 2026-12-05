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
	"log/slog"

	"github.com/snapflowio/microvm-go/internal/admission"
)

func (c *Cache) ReserveDisk(ctx context.Context, id string, resources admission.Resources) (*admission.Reservation, error) {
	c.ReclaimDisk(ctx, resources.DiskGiB)
	return c.admission.Reserve(ctx, id, resources)
}

func (c *Cache) ReclaimDisk(ctx context.Context, diskGiB int64, protectedKeyIDs ...string) {
	for c.admission.Available().DiskGiB < diskGiB {
		evicted, err := c.evictLeastRecentlyUsed(ctx, protectedKeyIDs...)
		if err != nil {
			if ctx.Err() == nil {
				slog.WarnContext(ctx, "could not evict a runtime template for disk capacity", "error", err)
			}
			return
		}
		if !evicted {
			return
		}
		if err := c.admission.SampleSupportDisk(); err != nil {
			slog.WarnContext(ctx, "could not resample machine support disk usage", "error", err)
			return
		}
	}
}
