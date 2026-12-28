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
	"maps"
	"sync"

	"github.com/snapflowio/microvm-go"
)

const operationValidateShape = "validate resource shape"

type ReclaimFunc func(ctx context.Context, diskGiB int64, protectedIDs ...string)

type Reservation struct {
	once       sync.Once
	controller *Controller
	id         string
	shared     []Allocation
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

func (c *Controller) ValidateShape(id string, resources Resources) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if err := resources.Validate(); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationValidateShape, "invalid instance resource shape: %w", err)
	}
	if err := c.checkLocked(c.newTally(), c.committed[id], resources); err != nil {
		return microvm.Errorf(microvm.CodeShapeExceedsCapacity, operationValidateShape, "%s", err.Error())
	}
	return nil
}

func (c *Controller) Reserve(ctx context.Context, id string, target Resources, shared ...Allocation) (*Reservation, error) {
	reservation, err := c.reserve(ctx, &Reservation{controller: c, id: id, shared: shared}, target, true)
	if err != nil {
		return nil, Annotate("reserve instance resources", err)
	}
	c.logLedger("admission reservation granted", id, target)
	return reservation, nil
}

func (c *Controller) ReserveAvailable(ctx context.Context, id string, target Resources) (*Reservation, error) {
	reservation, err := c.reserve(ctx, &Reservation{controller: c, id: id}, target, false)
	if err != nil {
		return nil, Annotate("reserve available instance resources", err)
	}
	c.logLedger("admission reservation granted", id, target)
	return reservation, nil
}

func (c *Controller) logLedger(message, id string, requested Resources) {
	claimed := c.Claimed()
	capacity := c.Capacity()
	c.logger.Debug(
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

func (c *Controller) reserve(ctx context.Context, reservation *Reservation, target Resources, awaitRelease bool) (*Reservation, error) {
	if reservation.id == "" {
		return nil, errors.New("admission reservation id is required")
	}
	if err := target.Validate(); err != nil {
		return nil, err
	}
	for _, allocation := range reservation.shared {
		if err := allocation.Resources.Validate(); err != nil {
			return nil, err
		}
	}
	defer c.stopWaiting(reservation.id)
	for {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		released, err := c.tryReserve(reservation, target, awaitRelease)
		if err == nil {
			return reservation, nil
		}
		if released == nil {
			return nil, err
		}
		select {
		case <-ctx.Done():
			return nil, fmt.Errorf("%w; capacity being released was not freed before the caller stopped waiting: %w", err, context.Cause(ctx))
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

func (c *Controller) tryReserve(reservation *Reservation, target Resources, awaitRelease bool) (<-chan struct{}, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	id := reservation.id
	held, growth := c.committed[id], c.growthLocked(reservation.shared)
	err := c.checkLocked(c.usedByOthersLocked(id), held, growth, target)
	if err == nil {
		c.grantLocked(reservation, target)
		c.leaveWaitingLocked(id)
		return nil, nil
	}
	if !awaitRelease {
		c.leaveWaitingLocked(id)
		return nil, err
	}
	if c.checkLocked(c.usedByOthersLocked(id, maps.Keys(c.releasing)), held, growth, target) == nil {
		c.waiting[id] = struct{}{}
		return c.released, err
	}
	yielding := c.usedByOthersLocked(id, maps.Keys(c.releasing), maps.Keys(c.preempted), maps.Keys(c.preemptible))
	if c.checkLocked(yielding, held, growth, target) != nil {
		c.leaveWaitingLocked(id)
		return nil, err
	}
	c.preemptLocked(id, growth, target)
	c.waiting[id] = struct{}{}
	return c.released, err
}

func (c *Controller) grantLocked(reservation *Reservation, target Resources) {
	c.claimPendingLocked(reservation, reservation.id, target)
	for _, allocation := range reservation.shared {
		c.claimPendingLocked(reservation, allocation.ID, c.pending[allocation.ID].covering(allocation.Resources))
	}
}

func (c *Controller) claimPendingLocked(reservation *Reservation, id string, target Resources) {
	c.updateClaimLocked(id, func() {
		c.pending[id] = target
		c.owners[id] = reservation
	})
}

func (c *Controller) finish(reservation *Reservation) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.dropPendingLocked(reservation, reservation.id)
	for _, allocation := range reservation.shared {
		c.dropPendingLocked(reservation, allocation.ID)
	}
}

func (c *Controller) dropPendingLocked(reservation *Reservation, id string) {
	if c.owners[id] != reservation {
		return
	}
	c.updateClaimLocked(id, func() {
		delete(c.pending, id)
		delete(c.owners, id)
	})
	c.notifyReleasedLocked()
}
