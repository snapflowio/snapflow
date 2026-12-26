// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package registrystore

import (
	"context"
	"maps"
	"slices"
	"sync"
)

type WriteGate struct {
	mu       sync.Mutex
	writers  int
	sweeping bool
	moved    chan struct{}
	changed  map[string]struct{}
}

func (gate *WriteGate) Enter(repository string) func(changed bool) {
	gate.mu.Lock()
	for gate.sweeping {
		moved := gate.movement()
		gate.mu.Unlock()
		<-moved
		gate.mu.Lock()
	}
	gate.writers++
	gate.mu.Unlock()
	return func(changed bool) {
		gate.mu.Lock()
		defer gate.mu.Unlock()
		if changed && gate.changed != nil && repository != "" {
			gate.changed[repository] = struct{}{}
		}
		gate.writers--
		if gate.writers == 0 {
			gate.announce()
		}
	}
}

func (gate *WriteGate) Lock(ctx context.Context) error {
	gate.mu.Lock()
	for gate.writers > 0 {
		moved := gate.movement()
		gate.mu.Unlock()
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-moved:
		}
		gate.mu.Lock()
	}
	gate.sweeping = true
	gate.mu.Unlock()
	return nil
}

func (gate *WriteGate) Unlock() {
	gate.mu.Lock()
	defer gate.mu.Unlock()
	gate.sweeping = false
	gate.announce()
}

func (gate *WriteGate) TrackChanges() {
	gate.mu.Lock()
	defer gate.mu.Unlock()
	gate.changed = make(map[string]struct{})
}

func (gate *WriteGate) TakeChanges() []string {
	gate.mu.Lock()
	defer gate.mu.Unlock()
	repositories := slices.Collect(maps.Keys(gate.changed))
	gate.changed = nil
	return repositories
}

func (gate *WriteGate) StopTracking() {
	gate.mu.Lock()
	defer gate.mu.Unlock()
	gate.changed = nil
}

func (gate *WriteGate) movement() <-chan struct{} {
	if gate.moved == nil {
		gate.moved = make(chan struct{})
	}
	return gate.moved
}

func (gate *WriteGate) announce() {
	if gate.moved != nil {
		close(gate.moved)
		gate.moved = nil
	}
}
