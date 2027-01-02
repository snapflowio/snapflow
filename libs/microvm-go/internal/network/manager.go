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
	"net/netip"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/dnsguard"
)

type Manager struct {
	platform

	config     addressing.Config
	scope      addressing.Scope
	slots      *slotRegistry
	peerChange chan struct{}

	applyMu    sync.Mutex
	resolverMu sync.Mutex

	mu                     sync.Mutex
	bindings               map[string]PolicyBinding
	unenforced             map[string]struct{}
	transits               map[netip.Addr]string
	memberships            map[string]environmentMembership
	environmentMembers     map[string][]string
	appliedPeers           map[string][]netip.Addr
	resolved               map[string]*resolvedState
	protected              *protectedDestinations
	public                 []netip.Addr
	edges                  []netip.Addr
	traffic                microvm.TrafficPolicy
	resolver               *dnsguard.Guard
	pool                   []netip.Addr
	resolvers              []netip.Addr
	poolCheckedAt          time.Time
	unresolvedBlockedHosts []string
	blockedHostAddresses   map[string][]netip.Addr
}

func NewManager(config addressing.Config) *Manager {
	scope := addressing.LiveScope()
	if config.Probe {
		scope = addressing.ProbeScope()
	}
	return &Manager{
		platform:             newPlatform(scope),
		config:               config,
		scope:                scope,
		slots:                newSlotRegistry(addressing.SlotCapacityOf(scope.Transit)),
		peerChange:           make(chan struct{}, 1),
		bindings:             make(map[string]PolicyBinding),
		unenforced:           make(map[string]struct{}),
		transits:             make(map[netip.Addr]string),
		appliedPeers:         make(map[string][]netip.Addr),
		resolved:             make(map[string]*resolvedState),
		resolvers:            dnsguard.PublicResolverAddresses(),
		blockedHostAddresses: make(map[string][]netip.Addr),
	}
}

func (m *Manager) Transit() netip.Prefix {
	return m.scope.Transit
}

func (m *Manager) Capacity() int64 {
	return int64(max(addressing.SlotCapacityOf(m.scope.Transit)-m.config.PoolSize, 0))
}

func (m *Manager) allocation(slot int) (addressing.Allocation, error) {
	return addressing.AllocationFor(m.scope, slot, addressing.DefaultResolver)
}

func (m *Manager) binding(id string) (PolicyBinding, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	binding, ok := m.bindings[id]
	return binding, ok
}

func (m *Manager) bindLocked(binding PolicyBinding) {
	m.unbindLocked(binding.InstanceID)
	m.bindings[binding.InstanceID] = binding
	if transit, err := netip.ParseAddr(binding.TransitInstance); err == nil {
		m.transits[transit] = binding.InstanceID
	}
}

func (m *Manager) unbindLocked(id string) {
	previous, bound := m.bindings[id]
	if !bound {
		return
	}
	delete(m.bindings, id)
	delete(m.unenforced, id)
	delete(m.appliedPeers, id)
	if transit, err := netip.ParseAddr(previous.TransitInstance); err == nil && m.transits[transit] == id {
		delete(m.transits, transit)
	}
}
