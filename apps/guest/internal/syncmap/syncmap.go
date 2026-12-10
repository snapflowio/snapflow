// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package syncmap

import (
	"maps"
	"slices"
	"sync"
)

type Map[K, V comparable] struct {
	mu    sync.RWMutex
	items map[K]V
}

func New[K, V comparable]() *Map[K, V] {
	return &Map[K, V]{items: make(map[K]V)}
}

func (m *Map[K, V]) SetIfAbsent(key K, value V) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, exists := m.items[key]; exists {
		return false
	}
	m.items[key] = value
	return true
}

func (m *Map[K, V]) Get(key K) (V, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	value, ok := m.items[key]
	return value, ok
}

func (m *Map[K, V]) Pop(key K) (V, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	value, ok := m.items[key]
	delete(m.items, key)
	return value, ok
}

func (m *Map[K, V]) Values() []V {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return slices.Collect(maps.Values(m.items))
}

func (m *Map[K, V]) CompareAndDelete(key K, value V) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	current, ok := m.items[key]
	if !ok || current != value {
		return false
	}
	delete(m.items, key)
	return true
}
