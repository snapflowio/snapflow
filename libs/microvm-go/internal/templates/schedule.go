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
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
)

func (c *Cache) Prepare(ctx context.Context, request microvm.CreateRequest) (string, error) {
	if !c.Eligible(request) {
		return "", errors.New("runtime request is not eligible for template preparation")
	}
	key, imageRecord, err := c.ResolveKey(ctx, request)
	if err != nil {
		return "", fmt.Errorf("resolve runtime template key: %w", err)
	}
	keyID, err := KeyID(key)
	if err != nil {
		return "", err
	}
	c.prepare(ctx, keyID, queuedSeed{key: key, request: SeedRequest(keyID, imageRecord, request)})
	return keyID, nil
}

func (c *Cache) PrepareAfter(ctx context.Context, templateErr error) {
	var notPrepared *NotPreparedError
	if errors.As(templateErr, &notPrepared) {
		c.prepareDemanded(ctx, notPrepared.KeyID, notPrepared.Key, notPrepared.SeedRequest)
	}
}

func (c *Cache) ScheduleSeeds(ctx context.Context) {
	for {
		released := c.admission.Released()
		c.buildQueued(ctx)
		select {
		case <-ctx.Done():
			return
		case <-released:
		case <-c.queued:
		}
	}
}

func (c *Cache) seedReady(ctx context.Context, candidate seedCandidate) error {
	if !c.admission.Idle() {
		return errMachineBusy
	}
	if c.pressured.Load() {
		return errDiskPressure
	}
	candidate.request.CPUShare = nil
	resources := seedResources(admission.RequestFootprint(candidate.request).WithNetwork(c.networked), candidate.request)
	if candidate.demanded {
		c.ReclaimDisk(ctx, resources.DiskGiB, candidate.keyID)
	}
	if !c.admission.Fits(resources) {
		return errNoSeedCapacity
	}
	return nil
}

func seedResources(create admission.Resources, request microvm.CreateRequest) admission.Resources {
	create.DiskGiB += request.MemoryQuota
	return create
}
