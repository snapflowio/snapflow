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

package admission

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
)

const (
	operationValidateShape = "validate resource shape"
	releasedCapacityWait   = 30 * time.Second
)

type ReclaimFunc func(ctx context.Context, diskGiB int64, protectedIDs ...string)

type Reservation struct {
	once       sync.Once
	controller *Controller
	id         string
}

func (r *Reservation) Finish() {
	if r == nil || r.controller == nil {
		return
	}
	r.once.Do(func() {
		r.controller.Refresh(r.id)
		r.controller.finish(r)
		r.controller.logLedger("admission reservation released", r.id, Resources{})
	})
}

func (c *Controller) ValidateShape(resources Resources) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	resources = c.wholeCores(resources)
	if err := resources.Validate(); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationValidateShape, "invalid instance resource shape: %w", err)
	}
	if err := validateAgainstCapacity(c.capacity, Resources{}, resources); err != nil {
		return microvm.Errorf(microvm.CodeShapeExceedsCapacity, operationValidateShape, "%s", err.Error())
	}
	return nil
}

func (c *Controller) Reserve(ctx context.Context, id string, target Resources) (*Reservation, error) {
	waitContext, cancel := context.WithTimeout(ctx, releasedCapacityWait)
	defer cancel()
	reservation, err := c.reserve(waitContext, id, target, true)
	if err != nil {
		return nil, Annotate("reserve instance resources", err)
	}
	c.logLedger("admission reservation granted", id, target)
	return reservation, nil
}

func (c *Controller) ReserveAvailable(ctx context.Context, id string, target Resources) (*Reservation, error) {
	reservation, err := c.reserve(ctx, id, target, false)
	if err != nil {
		return nil, Annotate("reserve available instance resources", err)
	}
	c.logLedger("admission reservation granted", id, target)
	return reservation, nil
}

func (c *Controller) logLedger(message, id string, requested Resources) {
	claimed := c.Claimed()
	capacity := c.Capacity()
	slog.Debug(
		message,
		"instance_id", id,
		"requested_vcpus", requested.CPUVCPUs,
		"requested_memory_mib", requested.MemoryMiB,
		"allocated_vcpus", claimed.CPUVCPUs,
		"allocated_memory_mib", claimed.MemoryMiB,
		"capacity_vcpus", capacity.CPUVCPUs,
		"capacity_memory_mib", capacity.MemoryMiB,
	)
}

func (c *Controller) reserve(ctx context.Context, id string, target Resources, awaitRelease bool) (*Reservation, error) {
	if id == "" {
		return nil, errors.New("admission reservation id is required")
	}
	if err := target.Validate(); err != nil {
		return nil, err
	}
	defer c.stopWaiting(id)
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		reservation, released, err := c.tryReserve(id, target, awaitRelease)
		if err == nil {
			return reservation, nil
		}
		if released == nil {
			return nil, err
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("%w; capacity being released did not free in time: %w", err, context.Cause(ctx))
		case <-released:
		}
	}
}

func (c *Controller) stopWaiting(id string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.leaveWaitingLocked(id)
}

func (c *Controller) leaveWaitingLocked(id string) {
	if _, waiting := c.waiting[id]; !waiting {
		return
	}
	delete(c.waiting, id)
	if len(c.pending) == 0 && len(c.waiting) == 0 {
		c.notifyReleasedLocked()
	}
}

func (c *Controller) tryReserve(id string, target Resources, awaitRelease bool) (*Reservation, <-chan struct{}, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	target = c.wholeCores(target)
	used := c.claimedTotal.subtract(c.claimLocked(id))
	err := validateAgainstCapacity(c.capacity, used, target)
	if err == nil {
		reservation := c.grantLocked(id, target)
		c.leaveWaitingLocked(id)
		return reservation, nil, nil
	}
	if !awaitRelease {
		c.leaveWaitingLocked(id)
		return nil, nil, err
	}
	if validateAgainstCapacity(c.capacity, used.subtract(c.yieldingLocked(id, maps.Keys(c.releasing))), target) == nil {
		c.waiting[id] = struct{}{}
		return nil, c.released, err
	}
	yielding := c.yieldingLocked(id, maps.Keys(c.releasing), maps.Keys(c.preempted), maps.Keys(c.preemptible))
	if validateAgainstCapacity(c.capacity, used.subtract(yielding), target) != nil {
		c.leaveWaitingLocked(id)
		return nil, nil, err
	}
	c.preemptLocked(id, used.subtract(c.yieldingLocked(id, maps.Keys(c.releasing), maps.Keys(c.preempted))), target)
	c.waiting[id] = struct{}{}
	return nil, c.released, err
}

func (c *Controller) grantLocked(id string, target Resources) *Reservation {
	reservation := &Reservation{controller: c, id: id}
	c.updateClaimLocked(id, func() {
		c.pending[id] = target
		c.owners[id] = reservation
	})
	return reservation
}

func (c *Controller) finish(reservation *Reservation) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.owners[reservation.id] != reservation {
		return
	}
	c.updateClaimLocked(reservation.id, func() {
		delete(c.pending, reservation.id)
		delete(c.owners, reservation.id)
	})
	c.notifyReleasedLocked()
}
