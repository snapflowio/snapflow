// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import "sync"

type Section[T any] struct {
	mu      sync.Mutex
	latest  *T
	changed chan struct{}
}

func newSection[T any]() *Section[T] {
	return &Section[T]{changed: make(chan struct{}, 1)}
}

func (section *Section[T]) Changed() <-chan struct{} {
	return section.changed
}

func (section *Section[T]) Latest() *T {
	section.mu.Lock()
	defer section.mu.Unlock()
	return section.latest
}

func (section *Section[T]) Next() (*T, bool) {
	select {
	case <-section.changed:
		return section.Latest(), true
	default:
		return nil, false
	}
}

func (section *Section[T]) publish(value *T) {
	if value == nil {
		return
	}
	section.set(value)
}

func (section *Section[T]) set(value *T) {
	section.mu.Lock()
	section.latest = value
	section.mu.Unlock()
	select {
	case section.changed <- struct{}{}:
	default:
	}
}
