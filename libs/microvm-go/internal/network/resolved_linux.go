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
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netns"
)

const (
	resolvedAddressGrace  = 30 * time.Second
	resolvedRefreshMargin = resolvedAddressGrace / 2
)

type resolvedEntry struct {
	expiry  time.Time
	domains []string
}

type flowRevocation struct {
	reset     bool
	resolved  bool
	withdrawn []netip.Prefix
	addresses []netip.Addr
}

type resolvedState struct {
	domains []string
	allowed []netip.Prefix
	entries map[netip.Addr]*resolvedEntry
	pending flowRevocation
}

func (m *Manager) resolvedResetPending(instanceID string) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	state, known := m.resolved[instanceID]
	return !known || state.pending.reset
}

func (m *Manager) updateResolvedPolicy(binding PolicyBinding, allowed []netip.Prefix) flowRevocation {
	m.mu.Lock()
	defer m.mu.Unlock()
	domains := slices.Clone(binding.Policy.AllowedDomains)
	state, known := m.resolved[binding.InstanceID]
	if !known {
		state = &resolvedState{
			domains: domains, allowed: slices.Clone(allowed), entries: make(map[netip.Addr]*resolvedEntry),
			pending: flowRevocation{reset: true},
		}
		m.resolved[binding.InstanceID] = state
		return state.pending
	}
	if state.pending.reset {
		clear(state.entries)
	}
	revocation := state.pending
	revocation.resolved = revocation.resolved || (len(state.domains) == 0 && len(domains) > 0)
	for _, prefix := range state.allowed {
		if !slices.Contains(allowed, prefix) && !slices.Contains(revocation.withdrawn, prefix) {
			revocation.withdrawn = append(revocation.withdrawn, prefix)
		}
	}
	removed := slices.DeleteFunc(slices.Clone(state.domains), func(domain string) bool { return slices.Contains(domains, domain) })
	revocation.addresses = append(revocation.addresses, state.forgetDomains(removed)...)
	revocation.addresses = slices.DeleteFunc(revocation.addresses, func(address netip.Addr) bool {
		_, readmitted := state.entries[address]
		return readmitted
	})
	state.domains = domains
	state.allowed = slices.Clone(allowed)
	state.pending = revocation
	return revocation
}

func (state *resolvedState) forgetDomains(removed []string) []netip.Addr {
	if len(removed) == 0 {
		return nil
	}
	var forgotten []netip.Addr
	for address, entry := range state.entries {
		entry.domains = slices.DeleteFunc(entry.domains, func(domain string) bool { return slices.Contains(removed, domain) })
		if len(entry.domains) == 0 {
			delete(state.entries, address)
			forgotten = append(forgotten, address)
		}
	}
	return forgotten
}

func (m *Manager) settleRevocation(instanceID string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if state, known := m.resolved[instanceID]; known {
		state.pending = flowRevocation{}
	}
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
	addresses, ttl := resolvedAddresses(request.Question[0].Name, response, denied)
	if len(addresses) == 0 {
		return nil
	}
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	binding, bound := m.binding(instanceID)
	if !bound || !m.resolvesFor(instanceID, request) {
		return nil
	}
	domain := canonicalDomain(request.Question[0].Name)
	entries, err := m.extendResolved(instanceID, domain, addresses, ttl)
	if err != nil || len(entries) == 0 {
		return err
	}
	ns, err := netns.GetFromName(binding.Namespace)
	if err != nil {
		return fmt.Errorf("open network namespace %s: %w", binding.Namespace, err)
	}
	defer ns.Close()
	return nftrules.AllowResolved(int(ns), entries)
}

func (m *Manager) extendResolved(
	instanceID, domain string,
	addresses []netip.Addr,
	ttl time.Duration,
) ([]nftrules.ResolvedAddress, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	state, known := m.resolved[instanceID]
	if !known {
		return nil, nil
	}
	now := time.Now()
	maps.DeleteFunc(state.entries, func(_ netip.Addr, entry *resolvedEntry) bool { return !entry.expiry.After(now) })
	untracked := 0
	for _, address := range addresses {
		if _, tracked := state.entries[address]; !tracked {
			untracked++
		}
	}
	if len(state.entries)+untracked > nftrules.ResolvedAllowedCapacity {
		return nil, fmt.Errorf("instance %s already holds %d resolved allowed addresses", instanceID, len(state.entries))
	}
	lifetime := ttl + resolvedAddressGrace
	covered := now.Add(lifetime - resolvedRefreshMargin)
	allowed := make([]nftrules.ResolvedAddress, 0, len(addresses))
	for _, address := range addresses {
		entry, tracked := state.entries[address]
		if !tracked {
			entry = &resolvedEntry{}
			state.entries[address] = entry
		}
		if !slices.Contains(entry.domains, domain) {
			entry.domains = append(entry.domains, domain)
		}
		if entry.expiry.After(covered) {
			continue
		}
		entry.expiry = now.Add(lifetime)
		allowed = append(allowed, nftrules.ResolvedAddress{Address: address, Timeout: lifetime})
	}
	return allowed, nil
}
