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
	"net/netip"
	"os"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netns"
)

const (
	poolRefreshInterval = time.Hour
	poolResolveTimeout  = 30 * time.Second
	httpPort            = 80
	httpsPort           = 443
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
	failures := []error{m.applyMachine(false)}
	for _, binding := range bindings {
		if err := m.applyBinding(binding.InstanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", binding.InstanceID, err))
		}
	}
	return errors.Join(failures...)
}

func (m *Manager) ensureResolver(ctx context.Context) error {
	started, err := m.startResolver(ctx)
	if err != nil || !started {
		return err
	}
	return m.applyMachine(false)
}

func (m *Manager) startResolver(ctx context.Context) (bool, error) {
	m.resolverMu.Lock()
	defer m.resolverMu.Unlock()
	m.mu.Lock()
	running := m.resolver != nil
	m.mu.Unlock()
	if running {
		return false, nil
	}
	resolver, err := newResolverGuard(upstreamResolverAddresses(), m.identify, m.allowResolved, m.resolverStopped, m.config.Logger)
	if err != nil {
		return false, err
	}
	if err := resolver.start(ctx); err != nil {
		return false, err
	}
	m.mu.Lock()
	m.resolver = resolver
	m.mu.Unlock()
	return true, nil
}

func (m *Manager) resolverStopped(resolver *resolverGuard) {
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
		resolver.stop(ctx)
	}
}

func (m *Manager) resolverPort() uint16 {
	if m.resolver == nil {
		return 0
	}
	return ResolverGuardPort
}

func (m *Manager) identify(source netip.Addr) (string, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	id, known := m.transits[source]
	return id, known
}

func (m *Manager) refreshPool(ctx context.Context) bool {
	m.mu.Lock()
	resolver := m.resolver
	hosts := slices.Clone(m.unresolvedBlockedHosts)
	fullRefresh := time.Since(m.poolCheckedAt) >= poolRefreshInterval
	m.mu.Unlock()
	if fullRefresh {
		hosts = slices.Concat(miningPoolHosts(), encryptedDNSHosts())
	}
	if resolver == nil || len(hosts) == 0 {
		return false
	}
	resolveContext, cancel := context.WithTimeout(ctx, poolResolveTimeout)
	defer cancel()
	startedAt := time.Now()
	resolved, failures := resolver.resolveHosts(resolveContext, hosts)
	if len(failures) > 0 {
		m.config.Logger.WarnContext(ctx, "blocked hosts did not resolve; keeping their last addresses and retrying", "hosts", len(failures), "error", joinHostErrors(failures))
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if fullRefresh {
		m.poolCheckedAt = startedAt
	}
	m.unresolvedBlockedHosts = slices.Sorted(maps.Keys(failures))
	maps.Copy(m.blockedHostAddresses, resolved)
	pool := m.blockedAddresses(miningPoolHosts())
	resolvers := mergeAddresses(publicResolverAddresses(), m.blockedAddresses(encryptedDNSHosts()))
	changed := !slices.Equal(pool, m.pool) || !slices.Equal(resolvers, m.resolvers)
	m.pool, m.resolvers = pool, resolvers
	return changed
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

func (m *Manager) ensureInspector(ctx context.Context, namespace string) error {
	m.mu.Lock()
	_, running := m.inspectors[namespace]
	m.mu.Unlock()
	if running {
		return nil
	}
	inspector, err := startStratumInspector(ctx, namespace, m.config.Logger)
	if err != nil {
		return err
	}
	m.mu.Lock()
	m.inspectors[namespace] = inspector
	m.mu.Unlock()
	return nil
}

func (m *Manager) stopInspector(namespace string) error {
	m.mu.Lock()
	inspector, running := m.inspectors[namespace]
	delete(m.inspectors, namespace)
	m.mu.Unlock()
	if !running {
		return nil
	}
	return inspector.stop()
}

func (m *Manager) stratumQueue(namespace string) *uint16 {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, running := m.inspectors[namespace]; !running {
		return nil
	}
	queue := stratumQueue
	return &queue
}

func (m *Manager) guardNamespace(allocation *Allocation) (netns.NsHandle, bool, error) {
	if allocation == nil || allocation.Namespace == "" {
		return netns.None(), false, nil
	}
	ns, err := netns.GetFromName(allocation.Namespace)
	if errors.Is(err, os.ErrNotExist) {
		return netns.None(), false, nil
	}
	if err != nil {
		return netns.None(), false, fmt.Errorf("open network namespace %s: %w", allocation.Namespace, err)
	}
	return ns, true, nil
}

func (m *Manager) ReadConnections(_ context.Context, allocation *Allocation) ([]microvm.ConnectionRecord, error) {
	ns, found, err := m.guardNamespace(allocation)
	if err != nil || !found {
		return nil, err
	}
	defer ns.Close()
	return nftrules.ReadConnectionRecords(int(ns))
}

func (m *Manager) ReadGuard(_ context.Context, allocation *Allocation) (microvm.GuardReading, error) {
	ns, found, err := m.guardNamespace(allocation)
	if err != nil || !found {
		return microvm.GuardReading{}, err
	}
	defer ns.Close()
	counters, err := nftrules.ReadInstanceCounters(int(ns))
	if err != nil {
		return microvm.GuardReading{}, err
	}
	endpoints, err := nftrules.ReadEndpoints(int(ns), nftrules.SetRecentEndpoints)
	if err != nil {
		return microvm.GuardReading{}, err
	}
	miningFlows, err := nftrules.ReadEndpoints(int(ns), nftrules.SetMiningFlows)
	if err != nil {
		return microvm.GuardReading{}, err
	}
	connections, err := nftrules.ReadConnectionRecords(int(ns))
	if err != nil {
		return microvm.GuardReading{}, err
	}
	summary := summarizeEndpoints(endpoints)
	summary.MiningPortFlows = len(miningFlows)
	reading := microvm.GuardReading{
		Counters: guardCounters(counters), Endpoints: summary, Connections: connections, Available: true,
	}
	m.mu.Lock()
	if inspector, ok := m.inspectors[allocation.Namespace]; ok {
		reading.StratumHits = inspector.hits.Load()
	}
	resolver := m.resolver
	m.mu.Unlock()
	if id, held := m.slots.holder(allocation.Slot); held && resolver != nil {
		reading.Resolver = resolver.reading(id)
	}
	return reading, nil
}

func guardCounters(counters map[string]nftrules.CounterReading) microvm.GuardCounters {
	packets := func(name string) uint64 { return counters[name].Packets }
	return microvm.GuardCounters{
		PacketsLimited:       packets(nftrules.CounterPacketsLimited),
		NewConnectionLimited: packets(nftrules.CounterNewConnectionLimited),
		DestinationLimited:   packets(nftrules.CounterDestinationLimited),
		ConnectionCapped:     packets(nftrules.CounterConnectionCapped),
		UDPLimited:           packets(nftrules.CounterUDPLimited),
		ICMPLimited:          packets(nftrules.CounterICMPLimited),
		SMTPBlocked:          packets(nftrules.CounterSMTPBlocked),
		DoTBlocked:           packets(nftrules.CounterDoTBlocked),
		PoolBlocked:          packets(nftrules.CounterPoolBlocked),
		ReflectionBlocked:    packets(nftrules.CounterReflectionBlocked),
		BruteForce:           packets(nftrules.CounterBruteForce),
		TCPAttempts:          packets(nftrules.CounterTCPAttempts),
		TCPRefused:           packets(nftrules.CounterTCPRefused),
	}
}

func summarizeEndpoints(endpoints []nftrules.Endpoint) microvm.EndpointSummary {
	ports := make(map[netip.Addr]int)
	nonWeb := make(map[netip.Addr]struct{})
	for _, endpoint := range endpoints {
		ports[endpoint.Address]++
		if endpoint.Port != httpPort && endpoint.Port != httpsPort {
			nonWeb[endpoint.Address] = struct{}{}
		}
	}
	summary := microvm.EndpointSummary{
		Endpoints:          len(endpoints),
		Destinations:       len(ports),
		NonWebDestinations: len(nonWeb),
		Saturated:          len(endpoints) >= nftrules.RecentEndpointsCapacity,
	}
	for _, count := range ports {
		summary.MaxPortsPerDestination = max(summary.MaxPortsPerDestination, count)
	}
	return summary
}
