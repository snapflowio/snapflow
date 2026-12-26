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
	"cmp"
	"context"
	"errors"
	"fmt"
	"iter"
	"log/slog"
	"maps"
	"slices"
	"sync"
)

type preemptibleClaim struct {
	preempt func()
	order   uint64
}

type Controller struct {
	mu                 sync.Mutex
	sampling           sync.Mutex
	logger             *slog.Logger
	probe              func(claimedDiskBytes uint64) (Resources, error)
	records            Records
	samples            chan struct{}
	cpuGranularity     int64
	sharesAcrossGroups bool
	capacity           Resources
	committed          map[string]Resources
	pending            map[string]Resources
	owners             map[string]*Reservation
	releasing          map[string]int
	preemptible        map[string]preemptibleClaim
	preemptOrder       uint64
	preempted          map[string]struct{}
	waiting            map[string]struct{}
	released           chan struct{}
}

type Config struct {
	Probe                   func(claimedDiskBytes uint64) (Resources, error)
	CPUGranularity          int64
	SharesCoresAcrossGroups bool
	Records                 Records
	Logger                  *slog.Logger
}

func NewController(config Config) (*Controller, error) {
	if config.Probe == nil || config.Records == nil {
		return nil, errors.New("admission capacity probe and instance records are required")
	}
	sample, err := config.Records.SampleDisk()
	if err != nil {
		return nil, fmt.Errorf("sample machine disk usage: %w", err)
	}
	capacity, err := config.Probe(sample.ClaimedBytes)
	if err != nil {
		return nil, err
	}
	if err := capacity.Validate(); err != nil {
		return nil, fmt.Errorf("validate admission capacity: %w", err)
	}
	if capacity.CPUVCPUs == 0 || capacity.MemoryMiB == 0 || capacity.DiskGiB == 0 {
		return nil, errors.New("cpu, memory, and disk admission capacity must be positive")
	}
	return &Controller{
		probe:              config.Probe,
		logger:             config.Logger,
		records:            config.Records,
		cpuGranularity:     config.CPUGranularity,
		sharesAcrossGroups: config.SharesCoresAcrossGroups,
		samples:            make(chan struct{}, 1),
		capacity:           capacity,
		committed:          make(map[string]Resources),
		pending:            make(map[string]Resources),
		owners:             make(map[string]*Reservation),
		releasing:          make(map[string]int),
		preemptible:        make(map[string]preemptibleClaim),
		preempted:          make(map[string]struct{}),
		waiting:            make(map[string]struct{}),
		released:           make(chan struct{}),
	}, nil
}

func (c *Controller) Rebuild(ctx context.Context, allocations []Allocation) {
	c.replace(allocations)
	claimed := c.Claimed()
	c.logger.InfoContext(
		ctx,
		"admission ledger rebuilt from running instances",
		"allocated_vcpus", claimed.CPUVCPUs,
		"allocated_memory_mib", claimed.MemoryMiB,
		"allocated_disk_gib", claimed.DiskGiB,
	)
}

func (c *Controller) replace(allocations []Allocation) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.committed = make(map[string]Resources, len(allocations))
	for _, allocation := range allocations {
		c.committed[allocation.ID] = c.committed[allocation.ID].add(allocation.Resources)
	}
	c.notifyReleasedLocked()
}

func (c *Controller) claimLocked(id string) Resources {
	return c.committed[id].covering(c.pending[id])
}

func (c *Controller) updateClaimLocked(id string, change func()) {
	before := c.claimLocked(id)
	change()
	after := c.claimLocked(id)
	if before.exceeds(after) {
		c.notifyReleasedLocked()
	}
}

func (c *Controller) Released() <-chan struct{} {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.released
}

func (c *Controller) BeginRelease(id string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.releasing[id]++
}

func (c *Controller) EndRelease(id string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	marks, releasing := c.releasing[id]
	if !releasing {
		return
	}
	if marks > 1 {
		c.releasing[id] = marks - 1
	} else {
		delete(c.releasing, id)
	}
	c.notifyReleasedLocked()
}

func (c *Controller) BeginPreemptible(id string, preempt func()) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.preemptOrder++
	c.preemptible[id] = preemptibleClaim{preempt: preempt, order: c.preemptOrder}
}

func (c *Controller) EndPreemptible(id string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.preemptible, id)
	if _, preempted := c.preempted[id]; preempted {
		delete(c.preempted, id)
		c.notifyReleasedLocked()
	}
}

func (c *Controller) Idle() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.pending) == 0 && len(c.waiting) == 0
}

func (c *Controller) preemptLocked(id string, growth, target Resources) {
	oldestFirst := slices.SortedFunc(maps.Keys(c.preemptible), func(left, right string) int {
		return cmp.Compare(c.preemptible[left].order, c.preemptible[right].order)
	})
	for _, candidate := range oldestFirst {
		used := c.usedByOthersLocked(id, maps.Keys(c.releasing), maps.Keys(c.preempted))
		if c.checkLocked(used, c.committed[id], growth, target) == nil {
			return
		}
		if candidate == id {
			continue
		}
		claim := c.preemptible[candidate]
		delete(c.preemptible, candidate)
		c.preempted[candidate] = struct{}{}
		claim.preempt()
	}
}

func (c *Controller) notifyReleasedLocked() {
	close(c.released)
	c.released = make(chan struct{})
}

func (c *Controller) usedByOthersLocked(id string, yielding ...iter.Seq[string]) tally {
	return c.claimedLocked(append(yielding, slices.Values([]string{id}))...)
}

func (c *Controller) Set(id string, resources Resources) {
	if c == nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.setLocked(id, resources)
}

func (c *Controller) Admit(ctx context.Context, id string, target Resources) error {
	reservation, err := c.reserve(ctx, &Reservation{controller: c, id: id}, target, true)
	if err != nil {
		return err
	}
	c.Set(id, target)
	c.finish(reservation)
	return nil
}

func (c *Controller) setLocked(id string, resources Resources) {
	c.updateClaimLocked(id, func() {
		if resources == (Resources{}) {
			delete(c.committed, id)
			return
		}
		c.committed[id] = resources
	})
}

func (c *Controller) Remove(id string) {
	c.Set(id, Resources{})
}

func (c *Controller) Committed() Resources {
	return c.CommittedExcept(func(string) bool { return false })
}

func (c *Controller) CommittedExcept(excluded func(id string) bool) Resources {
	c.mu.Lock()
	defer c.mu.Unlock()
	total := c.newTally()
	for id, resources := range c.committed {
		if !excluded(id) {
			c.count(&total, resources)
		}
	}
	return c.sum(total)
}

func (c *Controller) YieldingIDs() []string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return slices.Concat(
		slices.Collect(maps.Keys(c.preemptible)),
		slices.Collect(maps.Keys(c.preempted)),
		slices.Collect(maps.Keys(c.releasing)),
	)
}

func (c *Controller) Claimed() Resources {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.sum(c.claimedLocked())
}

func (c *Controller) Allocation(id string) Resources {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.committed[id]
}

func (c *Controller) Growth(allocations []Allocation) Resources {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.growthLocked(allocations)
}

func (c *Controller) growthLocked(allocations []Allocation) Resources {
	growth := Resources{}
	for _, allocation := range allocations {
		claimed := c.claimLocked(allocation.ID)
		growth = growth.add(claimed.covering(allocation.Resources).subtract(claimed))
	}
	return growth
}

func (c *Controller) Capacity() Resources {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.capacity
}

func (c *Controller) Available() Resources {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.capacity.subtract(c.sum(c.claimedLocked()))
}

func (c *Controller) updateCapacity(capacity Resources) error {
	if err := capacity.Validate(); err != nil {
		return fmt.Errorf("validate updated admission capacity: %w", err)
	}
	if capacity.CPUVCPUs == 0 || capacity.MemoryMiB == 0 || capacity.DiskGiB == 0 {
		return errors.New("cpu, memory, and disk admission capacity must be positive")
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	grew := capacity.exceeds(c.capacity)
	c.capacity = capacity
	if grew {
		c.notifyReleasedLocked()
	}
	return nil
}

func (c *Controller) Fits(target Resources) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.checkLocked(c.claimedLocked(), Resources{}, target) == nil
}

func (c *Controller) CPUGranularity() int64 {
	c.mu.Lock()
	defer c.mu.Unlock()
	return max(1, c.cpuGranularity)
}

func (c *Controller) SharesCoresAcrossGroups() bool {
	return c.sharesAcrossGroups
}
