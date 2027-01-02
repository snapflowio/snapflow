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
	"context"
	"errors"
	"fmt"
	"maps"
	"net/netip"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/dnsguard"
)

const (
	poolRefreshInterval = time.Hour
	poolResolveTimeout  = 30 * time.Second
)

func (m *Manager) SetTrafficPolicy(ctx context.Context, policy microvm.TrafficPolicy) error {
	if err := policy.Validate(); err != nil {
		return err
	}
	m.mu.Lock()
	if m.traffic == policy {
		m.mu.Unlock()
		return nil
	}
	m.traffic = policy
	bindings := make([]PolicyBinding, 0, len(m.bindings))
	for _, binding := range m.bindings {
		bindings = append(bindings, binding)
	}
	m.mu.Unlock()
	failures := []error{m.applyMachine(ctx, false)}
	for _, binding := range bindings {
		if err := m.applyBinding(ctx, binding.InstanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", binding.InstanceID, err))
		}
	}
	return errors.Join(failures...)
}

func (m *Manager) ensureResolver(ctx context.Context) error {
	m.resolverMu.Lock()
	defer m.resolverMu.Unlock()
	m.mu.Lock()
	running := m.resolver != nil
	m.mu.Unlock()
	if running {
		return nil
	}
	resolver, err := dnsguard.New(addressing.UpstreamResolverAddresses(), m.identify, m.lookupEnvironment, m.allowResolved, m.resolverStopped, m.config.Logger)
	if err != nil {
		return err
	}
	servers, err := m.resolverServers(ctx)
	if err != nil {
		return err
	}
	m.mu.Lock()
	m.resolver = resolver
	m.mu.Unlock()
	resolver.Start(ctx, servers)
	return nil
}

func (m *Manager) resolverStopped(resolver *dnsguard.Guard) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.resolver == resolver {
		m.resolver = nil
	}
}

func (m *Manager) stopResolver(ctx context.Context) {
	m.resolverMu.Lock()
	defer m.resolverMu.Unlock()
	m.mu.Lock()
	resolver := m.resolver
	m.resolver = nil
	m.mu.Unlock()
	if resolver != nil {
		resolver.Stop(ctx)
	}
}

func (m *Manager) identify(source netip.Addr) (string, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id, known := m.transits[source]
	return id, known
}

func (m *Manager) refreshPool(ctx context.Context) {
	m.mu.Lock()
	resolver := m.resolver
	hosts := slices.Clone(m.unresolvedBlockedHosts)
	fullRefresh := time.Since(m.poolCheckedAt) >= poolRefreshInterval
	m.mu.Unlock()
	if fullRefresh {
		hosts = slices.Concat(dnsguard.MiningPoolHosts(), dnsguard.EncryptedDNSHosts())
	}
	if resolver == nil || len(hosts) == 0 {
		return
	}
	resolveContext, cancel := context.WithTimeout(ctx, poolResolveTimeout)
	defer cancel()
	startedAt := time.Now()
	resolved, failures := resolver.ResolveHosts(resolveContext, hosts)
	if len(failures) > 0 {
		m.config.Logger.WarnContext(ctx, "blocked hosts did not resolve; keeping their last addresses and retrying", "hosts", len(failures), "error", joinHostErrors(failures))
	}
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	m.mu.Lock()
	defer m.mu.Unlock()
	if fullRefresh {
		m.poolCheckedAt = startedAt
	}
	m.unresolvedBlockedHosts = slices.Sorted(maps.Keys(failures))
	maps.Copy(m.blockedHostAddresses, resolved)
	pool := m.blockedAddresses(dnsguard.MiningPoolHosts())
	resolvers := mergeAddresses(dnsguard.PublicResolverAddresses(), m.blockedAddresses(dnsguard.EncryptedDNSHosts()))
	if !slices.Equal(pool, m.pool) || !slices.Equal(resolvers, m.resolvers) {
		m.pool, m.resolvers = pool, resolvers
		m.markUnenforcedLocked()
	}
}

func (m *Manager) blockedAddresses(hosts []string) []netip.Addr {
	groups := make([][]netip.Addr, 0, len(hosts))
	for _, host := range hosts {
		groups = append(groups, m.blockedHostAddresses[host])
	}
	return mergeAddresses(groups...)
}

func joinHostErrors(failures map[string]error) error {
	errs := make([]error, 0, len(failures))
	for _, host := range slices.Sorted(maps.Keys(failures)) {
		errs = append(errs, fmt.Errorf("%s: %w", host, failures[host]))
	}
	return errors.Join(errs...)
}

func mergeAddresses(groups ...[]netip.Addr) []netip.Addr {
	merged := slices.Concat(groups...)
	slices.SortFunc(merged, netip.Addr.Compare)
	return slices.Compact(merged)
}
