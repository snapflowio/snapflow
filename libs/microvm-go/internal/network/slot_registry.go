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

package network

import (
	"errors"
	"fmt"
	"slices"
	"sync"
)

var errNoFreeSlot = errors.New("every sandbox network slot is in use")

type slotRegistry struct {
	mu       sync.Mutex
	capacity int
	byID     map[string]int
	holders  map[int]string
	pooled   []int
	building map[int]struct{}
	draining map[int]struct{}
	freed    chan struct{}
}

func newSlotRegistry(capacity int) *slotRegistry {
	return &slotRegistry{
		capacity: capacity,
		byID:     make(map[string]int),
		holders:  make(map[int]string),
		building: make(map[int]struct{}),
		draining: make(map[int]struct{}),
		freed:    make(chan struct{}),
	}
}

func (registry *slotRegistry) holder(slot int) (string, bool) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	id, held := registry.holders[slot]
	return id, held
}

func (registry *slotRegistry) reserve(id string) (int, <-chan struct{}, error) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	if slot, held := registry.byID[id]; held {
		return slot, nil, nil
	}
	slot, err := registry.freeSlotLocked()
	if err != nil {
		if len(registry.draining) == 0 {
			return 0, nil, fmt.Errorf("all %d sandbox network slots are in use: %w", registry.capacity, err)
		}
		return 0, registry.freed, err
	}
	registry.holdLocked(id, slot)
	return slot, nil, nil
}

func (registry *slotRegistry) claimPooled(id string) (int, bool) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	if _, held := registry.byID[id]; held || len(registry.pooled) == 0 {
		return 0, false
	}
	slot := registry.pooled[0]
	registry.pooled = registry.pooled[1:]
	registry.holdLocked(id, slot)
	return slot, true
}

func (registry *slotRegistry) reserveForPool(size int) (int, bool) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	if len(registry.pooled)+len(registry.building) >= size {
		return 0, false
	}
	slot, err := registry.freeSlotLocked()
	if err != nil {
		return 0, false
	}
	registry.building[slot] = struct{}{}
	return slot, true
}

func (registry *slotRegistry) pool(slot int) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	delete(registry.building, slot)
	registry.pooled = append(registry.pooled, slot)
}

func (registry *slotRegistry) takePooled() []int {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	pooled := registry.pooled
	registry.pooled = nil
	for _, slot := range pooled {
		registry.draining[slot] = struct{}{}
	}
	return pooled
}

func (registry *slotRegistry) reassign(slot int, to string) (string, error) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	from, held := registry.holders[slot]
	if !held {
		return "", fmt.Errorf("sandbox network slot %d has no holder", slot)
	}
	if _, taken := registry.byID[to]; taken {
		return "", fmt.Errorf("instance %s already holds a sandbox network slot", to)
	}
	delete(registry.byID, from)
	registry.holdLocked(to, slot)
	return from, nil
}

func (registry *slotRegistry) drain(slot int, id string) bool {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	if holder, held := registry.holders[slot]; held {
		if holder != id {
			return false
		}
		delete(registry.byID, id)
		delete(registry.holders, slot)
	}
	delete(registry.building, slot)
	registry.pooled = slices.DeleteFunc(registry.pooled, func(pooled int) bool { return pooled == slot })
	registry.draining[slot] = struct{}{}
	return true
}

func (registry *slotRegistry) free(slot int) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	delete(registry.draining, slot)
	close(registry.freed)
	registry.freed = make(chan struct{})
}

func (registry *slotRegistry) replace(allocations map[string]Allocation) error {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	byID := make(map[string]int, len(allocations))
	holders := make(map[int]string, len(allocations))
	for id, allocation := range allocations {
		if allocation.Slot < 0 || allocation.Slot >= registry.capacity {
			return fmt.Errorf("instance %s holds transit slot %d outside the configured range", id, allocation.Slot)
		}
		if owner, taken := holders[allocation.Slot]; taken {
			return fmt.Errorf("instances %s and %s hold the same transit slot %d", owner, id, allocation.Slot)
		}
		holders[allocation.Slot] = id
		byID[id] = allocation.Slot
	}
	registry.byID, registry.holders = byID, holders
	registry.pooled = nil
	clear(registry.building)
	clear(registry.draining)
	return nil
}

func (registry *slotRegistry) holdLocked(id string, slot int) {
	registry.byID[id] = slot
	registry.holders[slot] = id
}

func (registry *slotRegistry) freeSlotLocked() (int, error) {
	for slot := range registry.capacity {
		if registry.inUseLocked(slot) {
			continue
		}
		return slot, nil
	}
	return 0, errNoFreeSlot
}

func (registry *slotRegistry) inUseLocked(slot int) bool {
	if _, held := registry.holders[slot]; held {
		return true
	}
	if _, building := registry.building[slot]; building {
		return true
	}
	if _, draining := registry.draining[slot]; draining {
		return true
	}
	return slices.Contains(registry.pooled, slot)
}
