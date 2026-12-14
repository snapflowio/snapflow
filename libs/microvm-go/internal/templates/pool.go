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
	"maps"
	"slices"
	"sync"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
)

type Member struct {
	ID      string
	Process cloudhypervisor.Process
}

type Pool struct {
	cache      *Cache
	preparer   MemberPreparer
	background *sync.WaitGroup
	size       int
	mu         sync.Mutex
	demanded   map[string]Key
	members    map[string][]Member
	preparing  map[string]struct{}
	changed    chan struct{}
}

func newPool(size int, cache *Cache, preparer MemberPreparer, background *sync.WaitGroup) *Pool {
	return &Pool{
		cache:      cache,
		preparer:   preparer,
		background: background,
		size:       max(0, size),
		demanded:   make(map[string]Key),
		members:    make(map[string][]Member),
		preparing:  make(map[string]struct{}),
		changed:    make(chan struct{}, 1),
	}
}

func (pool *Pool) enabled() bool {
	return pool.size > 0
}

func (pool *Pool) Signal() {
	select {
	case pool.changed <- struct{}{}:
	default:
	}
}

func (pool *Pool) Demand(keyID string, key Key) {
	if !pool.enabled() {
		return
	}
	pool.mu.Lock()
	_, known := pool.demanded[keyID]
	pool.demanded[keyID] = key
	pool.mu.Unlock()
	if !known {
		pool.Signal()
	}
}

func (pool *Pool) forget(keyID string) []Member {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	delete(pool.demanded, keyID)
	members := pool.members[keyID]
	delete(pool.members, keyID)
	return members
}

func (pool *Pool) withdraw(keyID string) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	delete(pool.demanded, keyID)
}

type demand struct {
	keyID string
	key   Key
}

func (pool *Pool) unfilled() []demand {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	var demands []demand
	for _, keyID := range slices.Sorted(maps.Keys(pool.demanded)) {
		if len(pool.members[keyID]) < pool.size {
			demands = append(demands, demand{keyID: keyID, key: pool.demanded[keyID]})
		}
	}
	return demands
}

func (pool *Pool) add(preparation context.Context, keyID string, member Member) bool {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	if preparation.Err() != nil {
		return false
	}
	if _, demanded := pool.demanded[keyID]; !demanded || len(pool.members[keyID]) >= pool.size {
		return false
	}
	pool.members[keyID] = append(pool.members[keyID], member)
	return true
}

func (pool *Pool) Take(keyID string) (Member, bool) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	members := pool.members[keyID]
	if len(members) == 0 {
		return Member{}, false
	}
	member := members[0]
	pool.members[keyID] = members[1:]
	return member, true
}

func (pool *Pool) remove(memberID string) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	for keyID, members := range pool.members {
		pool.members[keyID] = slices.DeleteFunc(members, func(member Member) bool { return member.ID == memberID })
	}
}

func (pool *Pool) keyForSeed(seedID string) (string, bool) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	for _, keyID := range slices.Concat(slices.Collect(maps.Keys(pool.demanded)), slices.Collect(maps.Keys(pool.members))) {
		if seedIDFor(keyID) == seedID {
			return keyID, true
		}
	}
	return "", false
}

func (pool *Pool) drain() []Member {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	var drained []Member
	for _, keyID := range slices.Sorted(maps.Keys(pool.members)) {
		drained = append(drained, pool.members[keyID]...)
	}
	clear(pool.demanded)
	clear(pool.members)
	return drained
}

func (pool *Pool) MemberIDs() []string {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	ids := slices.Collect(maps.Keys(pool.preparing))
	for _, members := range pool.members {
		for _, member := range members {
			ids = append(ids, member.ID)
		}
	}
	return ids
}

func (pool *Pool) beginPreparing(memberID string) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	pool.preparing[memberID] = struct{}{}
}

func (pool *Pool) endPreparing(memberID string) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	delete(pool.preparing, memberID)
}

func (pool *Pool) ready(memberID string) bool {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	for _, members := range pool.members {
		if slices.ContainsFunc(members, func(member Member) bool { return member.ID == memberID }) {
			return true
		}
	}
	return false
}
