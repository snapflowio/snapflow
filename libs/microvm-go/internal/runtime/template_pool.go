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

package runtime

import (
	"maps"
	"slices"
	"sync"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/template"
)

type templateSource string

const (
	templateSourcePool templateSource = "pool"
	templateSourceFork templateSource = "fork"
)

type pooledVM struct {
	id      string
	process cloudhypervisor.Process
}

type templatePool struct {
	size     int
	mu       sync.Mutex
	demanded map[string]template.Key
	members  map[string][]pooledVM
	changed  chan struct{}
}

func newTemplatePool(size int) *templatePool {
	return &templatePool{
		size:     max(0, size),
		demanded: make(map[string]template.Key),
		members:  make(map[string][]pooledVM),
		changed:  make(chan struct{}, 1),
	}
}

func (pool *templatePool) enabled() bool {
	return pool.size > 0
}

func (pool *templatePool) signal() {
	select {
	case pool.changed <- struct{}{}:
	default:
	}
}

func (pool *templatePool) demand(keyID string, key template.Key) {
	if !pool.enabled() {
		return
	}
	pool.mu.Lock()
	_, known := pool.demanded[keyID]
	pool.demanded[keyID] = key
	pool.mu.Unlock()
	if !known {
		pool.signal()
	}
}

func (pool *templatePool) forget(keyID string) []pooledVM {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	delete(pool.demanded, keyID)
	members := pool.members[keyID]
	delete(pool.members, keyID)
	return members
}

func (pool *templatePool) withdraw(keyID string) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	delete(pool.demanded, keyID)
}

type poolDemand struct {
	keyID string
	key   template.Key
}

func (pool *templatePool) unfilled() []poolDemand {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	var demands []poolDemand
	for _, keyID := range slices.Sorted(maps.Keys(pool.demanded)) {
		if len(pool.members[keyID]) < pool.size {
			demands = append(demands, poolDemand{keyID: keyID, key: pool.demanded[keyID]})
		}
	}
	return demands
}

func (pool *templatePool) add(keyID string, member pooledVM) bool {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	if _, demanded := pool.demanded[keyID]; !demanded || len(pool.members[keyID]) >= pool.size {
		return false
	}
	pool.members[keyID] = append(pool.members[keyID], member)
	return true
}

func (pool *templatePool) take(keyID string) (pooledVM, bool) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	members := pool.members[keyID]
	if len(members) == 0 {
		return pooledVM{}, false
	}
	member := members[0]
	pool.members[keyID] = members[1:]
	return member, true
}

func (pool *templatePool) remove(memberID string) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	for keyID, members := range pool.members {
		pool.members[keyID] = slices.DeleteFunc(members, func(member pooledVM) bool { return member.id == memberID })
	}
}

func (pool *templatePool) keyForSeed(seedID string) (string, bool) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	for _, keyID := range slices.Concat(slices.Collect(maps.Keys(pool.demanded)), slices.Collect(maps.Keys(pool.members))) {
		if template.SeedID(keyID) == seedID {
			return keyID, true
		}
	}
	return "", false
}

func (pool *templatePool) drain() []pooledVM {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	var drained []pooledVM
	for _, keyID := range slices.Sorted(maps.Keys(pool.members)) {
		drained = append(drained, pool.members[keyID]...)
	}
	clear(pool.demanded)
	clear(pool.members)
	return drained
}

func (pool *templatePool) memberIDs() []string {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	var ids []string
	for _, members := range pool.members {
		for _, member := range members {
			ids = append(ids, member.id)
		}
	}
	return ids
}
