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

//go:build linux

package network

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"
	"sync"

	"github.com/snapflowio/microvm-go/internal/network/addressing"
)

const pooledHolder = ""

func (m *Manager) Run(ctx context.Context) {
	defer m.drainPool()
	defer m.stopResolver(context.WithoutCancel(ctx))
	var peers sync.WaitGroup
	peers.Go(func() { m.followPeerChanges(ctx) })
	defer peers.Wait()
	for {
		m.fillPool(ctx)
		select {
		case <-ctx.Done():
			return
		case <-m.refill:
		}
	}
}

func (m *Manager) WaitReleased() {
	m.teardowns.Wait()
}

func (m *Manager) signalRefill() {
	select {
	case m.refill <- struct{}{}:
	default:
	}
}

func (m *Manager) fillPool(ctx context.Context) {
	for ctx.Err() == nil {
		slot, reserved := m.slots.reserveForPool(m.config.PoolSize)
		if !reserved {
			return
		}
		allocation, err := m.allocation(slot)
		if err != nil {
			m.slots.drain(slot, pooledHolder)
			m.slots.free(slot)
			m.config.Logger.ErrorContext(ctx, "could not address a pooled sandbox network", "slot", slot, "error", err)
			return
		}
		if err := m.buildPooledSlot(ctx, allocation); err != nil {
			m.config.Logger.ErrorContext(ctx, "could not prepare a pooled sandbox network", "namespace", allocation.Namespace, "error", err)
			if m.slots.drain(slot, pooledHolder) {
				m.teardowns.Go(func() { m.dismantle(allocation) })
			}
			return
		}
		m.slots.pool(slot)
	}
}

func (m *Manager) buildPooledSlot(ctx context.Context, allocation addressing.Allocation) error {
	if err := m.ensureMachineReady(ctx); err != nil {
		return err
	}
	return m.buildNamespace(ctx, pooledHolder, allocation, noNamespaceOwner, tapOwner{})
}

func (m *Manager) claimPooledSlot(ctx context.Context, id string, slot int) (*addressing.Allocation, error) {
	m.signalRefill()
	allocation, err := m.allocation(slot)
	if err != nil {
		m.slots.drain(slot, id)
		m.slots.free(slot)
		return nil, err
	}
	tap, err := m.tapOwner(id)
	if err == nil {
		err = setTAPOwner(allocation.Namespace, tap)
	}
	if err != nil {
		return nil, errors.Join(fmt.Errorf("claim a pooled sandbox network: %w", err), m.Release(ctx, id, &allocation))
	}
	return &allocation, nil
}

func (m *Manager) drainPool() {
	for _, slot := range m.slots.takePooled() {
		allocation, err := m.allocation(slot)
		if err != nil {
			m.config.Logger.Error("could not address a pooled sandbox network for teardown", "slot", slot, "error", err)
			continue
		}
		m.teardown(allocation)
	}
	m.WaitReleased()
}

func (m *Manager) teardown(allocation addressing.Allocation) {
	m.teardowns.Go(func() {
		if m.dismantle(allocation) {
			m.signalRefill()
		}
	})
}

func (m *Manager) dismantle(allocation addressing.Allocation) bool {
	if err := m.removeSlot(allocation); err != nil {
		m.config.Logger.Error("could not tear down a released sandbox network; network maintenance retries it",
			"namespace", allocation.Namespace, "error", err)
		m.mu.Lock()
		m.failedTeardowns[allocation.Slot] = allocation
		m.mu.Unlock()
		return false
	}
	m.slots.free(allocation.Slot)
	return true
}

func (m *Manager) removeSlot(allocation addressing.Allocation) error {
	m.teardownMu.Lock()
	defer m.teardownMu.Unlock()
	failures := []error{m.stopInspector(allocation.Namespace), deleteLink(allocation.MachineVeth)}
	if allocation.Namespace != "" {
		failures = append(failures, DeleteNamespace(allocation.Namespace))
	}
	return errors.Join(failures...)
}

func (m *Manager) retryTeardowns() {
	m.mu.Lock()
	failed := m.failedTeardowns
	m.failedTeardowns = make(map[int]addressing.Allocation)
	m.mu.Unlock()
	for _, slot := range slices.Sorted(maps.Keys(failed)) {
		m.teardown(failed[slot])
	}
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
