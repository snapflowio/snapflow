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
	"fmt"
	"maps"
	"net/netip"
	"slices"
	"time"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go/internal/netrules"
	"github.com/vishvananda/netns"
)

const resolvedAddressGrace = 30 * time.Second

type resolvedState struct {
	domains []string
	expiry  map[netip.Addr]time.Time
}

func (m *Manager) resolvedResetNeeded(binding PolicyBinding) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	state, known := m.resolved[binding.InstanceID]
	if !known {
		return true
	}
	return slices.ContainsFunc(state.domains, func(domain string) bool {
		return !slices.Contains(binding.Policy.AllowedDomains, domain)
	})
}

func (m *Manager) recordResolvedPolicy(binding PolicyBinding, reset bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	state, known := m.resolved[binding.InstanceID]
	if !known || reset {
		state = &resolvedState{expiry: make(map[netip.Addr]time.Time)}
		m.resolved[binding.InstanceID] = state
	}
	state.domains = slices.Clone(binding.Policy.AllowedDomains)
}

func (m *Manager) resolvesFor(instanceID string, request *dns.Msg) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	state, known := m.resolved[instanceID]
	return known && allowedQuestion(state.domains, request)
}

func (m *Manager) allowResolved(instanceID string, request, response *dns.Msg) error {
	if !m.resolvesFor(instanceID, request) {
		return nil
	}
	denied, err := m.currentDenied()
	if err != nil {
		return err
	}
	addresses, ttl := resolvedAddresses(response, denied)
	if len(addresses) == 0 {
		return nil
	}
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	binding, bound := m.binding(instanceID)
	if !bound || !m.resolvesFor(instanceID, request) {
		return nil
	}
	entries, err := m.extendResolved(instanceID, addresses, ttl+resolvedAddressGrace)
	if err != nil {
		return err
	}
	ns, err := netns.GetFromName(binding.Namespace)
	if err != nil {
		return fmt.Errorf("open network namespace %s: %w", binding.Namespace, err)
	}
	defer ns.Close()
	return netrules.AllowResolved(int(ns), entries)
}

func (m *Manager) extendResolved(instanceID string, addresses []netip.Addr, lifetime time.Duration) ([]netrules.ResolvedAddress, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	state, known := m.resolved[instanceID]
	if !known {
		return nil, nil
	}
	now := time.Now()
	maps.DeleteFunc(state.expiry, func(_ netip.Addr, expiry time.Time) bool { return !expiry.After(now) })
	untracked := 0
	for _, address := range addresses {
		if _, tracked := state.expiry[address]; !tracked {
			untracked++
		}
	}
	if len(state.expiry)+untracked > netrules.ResolvedAllowedCapacity {
		return nil, fmt.Errorf("instance %s already holds %d resolved allowed addresses", instanceID, len(state.expiry))
	}
	entries := make([]netrules.ResolvedAddress, 0, len(addresses))
	for _, address := range addresses {
		expiry := now.Add(lifetime)
		if current := state.expiry[address]; current.After(expiry) {
			expiry = current
		}
		state.expiry[address] = expiry
		entries = append(entries, netrules.ResolvedAddress{Address: address, Timeout: expiry.Sub(now)})
	}
	return entries, nil
}
