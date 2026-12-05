// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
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
	"log/slog"
	"net"
	"net/netip"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netlink"
	"github.com/vishvananda/netns"
	"golang.org/x/sys/unix"
)

type Manager struct {
	config     Config
	namespaces string
	transit    netip.Prefix
	slots      *slotRegistry
	firewall   firewallIntegration
	refill     chan struct{}
	teardowns  sync.WaitGroup
	teardownMu sync.Mutex

	applyMu    sync.Mutex
	resolverMu sync.Mutex
	firewallMu sync.Mutex

	mu                     sync.Mutex
	bindings               map[string]PolicyBinding
	unenforced             map[string]struct{}
	transits               map[netip.Addr]string
	resolved               map[string]*resolvedState
	denied                 []netip.Prefix
	public                 []netip.Addr
	traffic                microvm.TrafficPolicy
	resolver               *resolverGuard
	pool                   []netip.Addr
	resolvers              []netip.Addr
	poolCheckedAt          time.Time
	unresolvedBlockedHosts []string
	blockedHostAddresses   map[string][]netip.Addr
	inspectors             map[string]*stratumInspector
	firewallReady          bool
	appliedHost            nftrules.Machine
	hostApplied            bool
	appliedTraffic         microvm.TrafficPolicy
	trafficApplied         bool
	failedTeardowns        map[int]Allocation
}

func NewManager(config Config) *Manager {
	return newManager(config, namespacePrefix)
}

func newManager(config Config, namespaces string) *Manager {
	transit := netip.MustParsePrefix(defaultTransit).Masked()
	return &Manager{
		config:               config,
		namespaces:           namespaces,
		transit:              transit,
		slots:                newSlotRegistry(slotCapacity(transit)),
		firewall:             firewallIntegration{vethPrefix: VethPrefix, transit: transit.String()},
		refill:               make(chan struct{}, 1),
		failedTeardowns:      make(map[int]Allocation),
		bindings:             make(map[string]PolicyBinding),
		unenforced:           make(map[string]struct{}),
		transits:             make(map[netip.Addr]string),
		resolved:             make(map[string]*resolvedState),
		inspectors:           make(map[string]*stratumInspector),
		resolvers:            publicResolverAddresses(),
		blockedHostAddresses: make(map[string][]netip.Addr),
	}
}

func (m *Manager) Capacity() int64 {
	return int64(max(slotCapacity(m.transit)-m.config.PoolSize, 0))
}

func (m *Manager) allocation(slot int) (Allocation, error) {
	return allocationFor(m.namespaces, slot, m.transit, defaultResolver)
}

func (m *Manager) Allocate(ctx context.Context, id string) (*Allocation, error) {
	if err := m.ensureHostReady(ctx); err != nil {
		return nil, err
	}
	if slot, claimed := m.slots.claimPooled(id); claimed {
		return m.claimPooledSlot(ctx, id, slot)
	}
	for {
		slot, freed, err := m.slots.reserve(id)
		if err == nil {
			return m.buildReservedSlot(ctx, id, slot)
		}
		if freed == nil {
			return nil, err
		}
		select {
		case <-freed:
		case <-ctx.Done():
			return nil, fmt.Errorf("wait for a sandbox network slot to drain: %w", ctx.Err())
		}
	}
}

func (m *Manager) buildReservedSlot(ctx context.Context, id string, slot int) (*Allocation, error) {
	allocation, err := m.allocation(slot)
	if err != nil {
		m.slots.drain(slot, id)
		m.slots.free(slot)
		return nil, err
	}
	tap, err := m.tapOwner(id)
	if err != nil {
		return nil, errors.Join(err, m.Release(ctx, id, &allocation))
	}
	if err := m.buildNamespace(ctx, id, allocation, noNamespaceOwner, tap); err != nil {
		return nil, errors.Join(err, m.Release(ctx, id, &allocation))
	}
	return &allocation, nil
}

func (m *Manager) buildNamespace(ctx context.Context, id string, allocation Allocation, owner int, tap tapOwner) error {
	ns, err := openNamespace(allocation.Namespace, owner)
	if err != nil {
		return err
	}
	defer ns.Close()
	if err := wireNamespace(ns, tap, allocation); err != nil {
		return err
	}
	if err := m.capVethUpload(allocation.HostVeth); err != nil {
		return err
	}
	if err := m.ensureInspector(ctx, allocation.Namespace); err != nil {
		slog.WarnContext(ctx, "could not start stratum inspection; sandbox traffic is not inspected", "namespace", allocation.Namespace, "error", err)
	}
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	binding, bound := m.binding(id)
	if !bound {
		binding = PolicyBinding{
			InstanceID: id, Namespace: allocation.Namespace,
			TransitSandbox: allocation.TransitSandbox, TransitHost: allocation.TransitHost,
			Policy: EgressPolicy{BlockAll: true},
		}
	}
	return m.applySandboxRules(ns, binding, bound)
}

func (m *Manager) Release(ctx context.Context, id string, allocation *Allocation) error {
	if allocation == nil || allocation.Namespace == "" {
		return nil
	}
	m.mu.Lock()
	m.unbindLocked(id)
	delete(m.resolved, id)
	resolver := m.resolver
	m.mu.Unlock()
	if resolver != nil {
		resolver.forget(id)
	}
	if m.slots.drain(allocation.Slot, id) {
		m.teardown(*allocation)
	}
	slog.DebugContext(ctx, "released instance network", "instance_id", id, "namespace", allocation.Namespace)
	return m.applyHost(false)
}

func (m *Manager) Reassign(ctx context.Context, allocation Allocation, instanceID string) (Allocation, error) {
	from, err := m.slots.reassign(allocation.Slot, instanceID)
	if err != nil {
		return Allocation{}, err
	}
	m.mu.Lock()
	m.unbindLocked(from)
	delete(m.resolved, from)
	resolver := m.resolver
	m.mu.Unlock()
	if resolver != nil {
		resolver.forget(from)
	}
	slog.DebugContext(ctx, "reassigned instance network", "from", from, "to", instanceID, "namespace", allocation.Namespace)
	return allocation, nil
}

func (m *Manager) Reconcile(ctx context.Context, allocations map[string]Allocation, owners map[string]int) error {
	if err := m.slots.replace(allocations); err != nil {
		return err
	}
	if err := m.ensureHost(ctx, true); err != nil {
		return err
	}
	failures := []error{m.ensureFirewall(ctx)}
	expectedNamespaces := make(map[string]struct{}, len(allocations))
	expectedVeths := make(map[string]struct{}, len(allocations))
	for id, allocation := range allocations {
		if err := ctx.Err(); err != nil {
			return err
		}
		expectedNamespaces[allocation.Namespace] = struct{}{}
		expectedVeths[allocation.HostVeth] = struct{}{}
		if err := m.restoreNamespace(ctx, id, allocation, owners[id]); err != nil {
			failures = append(failures, fmt.Errorf("restore network of instance %s: %w", id, err))
		}
	}
	failures = append(failures, removeOrphans(m.namespaces, expectedNamespaces, expectedVeths)...)
	return errors.Join(failures...)
}

func (m *Manager) restoreNamespace(ctx context.Context, id string, allocation Allocation, owner int) error {
	tap, err := m.tapOwner(id)
	if err != nil {
		return err
	}
	return m.buildNamespace(ctx, id, allocation, owner, tap)
}

func removeOrphans(namespacePrefix string, namespaces, veths map[string]struct{}) []error {
	var failures []error
	entries, err := os.ReadDir(namespaceDirectory)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		failures = append(failures, fmt.Errorf("list network namespaces: %w", err))
	}
	for _, entry := range entries {
		name := entry.Name()
		if _, expected := namespaces[name]; expected || !strings.HasPrefix(name, namespacePrefix) {
			continue
		}
		if err := deleteNamespace(name); err != nil {
			failures = append(failures, err)
		}
	}
	links, err := netlink.LinkList()
	if err != nil {
		return append(failures, fmt.Errorf("list host links: %w", err))
	}
	for _, link := range links {
		name := link.Attrs().Name
		if _, expected := veths[name]; expected || !strings.HasPrefix(name, VethPrefix) {
			continue
		}
		if err := deleteLink(name); err != nil {
			failures = append(failures, err)
		}
	}
	return failures
}

func deleteLink(name string) error {
	if name == "" {
		return nil
	}
	return deleteLinkWith(&netlink.Handle{}, name)
}

func (m *Manager) Maintain(ctx context.Context) error {
	m.mu.Lock()
	public := m.public
	m.mu.Unlock()
	denied, err := deniedDestinations(public)
	if err != nil {
		return err
	}
	m.mu.Lock()
	deniedChanged := !slices.Equal(denied, m.denied)
	m.denied = denied
	m.mu.Unlock()
	if err := m.ensureHost(ctx, true); err != nil {
		return err
	}
	firewallErr := m.ensureFirewall(ctx)
	m.retryTeardowns()
	m.signalRefill()
	poolChanged := m.refreshPool(ctx)
	reapplyAll := deniedChanged || poolChanged
	m.mu.Lock()
	instanceIDs := make([]string, 0, len(m.bindings))
	for instanceID := range m.bindings {
		if _, failed := m.unenforced[instanceID]; reapplyAll || failed {
			instanceIDs = append(instanceIDs, instanceID)
		}
	}
	m.mu.Unlock()
	failures := []error{firewallErr}
	for _, instanceID := range instanceIDs {
		if err := m.applyBinding(instanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", instanceID, err))
		}
	}
	return errors.Join(failures...)
}

func (m *Manager) ensureHostReady(ctx context.Context) error {
	if err := m.ensureHost(ctx, false); err != nil {
		return err
	}
	m.mu.Lock()
	ready := m.firewallReady
	m.mu.Unlock()
	if ready {
		return nil
	}
	return m.ensureFirewall(ctx)
}

func (m *Manager) ensureFirewall(ctx context.Context) error {
	m.firewallMu.Lock()
	defer m.firewallMu.Unlock()
	err := m.firewall.ensure(ctx)
	m.mu.Lock()
	m.firewallReady = err == nil
	m.mu.Unlock()
	if err != nil {
		return fmt.Errorf("integrate with the host firewall; new sandbox networks stay off until it succeeds: %w", err)
	}
	return nil
}

func (m *Manager) ensureHost(ctx context.Context, force bool) error {
	if err := m.applyHost(force); err != nil {
		return err
	}
	if err := m.ensureResolver(ctx); err != nil {
		return fmt.Errorf("start the sandbox DNS guard; sandbox networking stays off without it: %w", err)
	}
	return nil
}

func (m *Manager) applyHost(force bool) error {
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	m.mu.Lock()
	var peers []nftrules.PeerLink
	for _, binding := range m.bindings {
		own, ownErr := netip.ParseAddr(binding.TransitSandbox)
		for _, peer := range binding.PeerTransits {
			address, err := netip.ParseAddr(peer)
			if ownErr == nil && err == nil && own.Less(address) {
				peers = append(peers, nftrules.PeerLink{Left: own, Right: address})
			}
		}
	}
	traffic := m.traffic
	resolverPort := m.resolverPort()
	m.mu.Unlock()
	slices.SortFunc(peers, comparePeerLinks)
	uplinks, err := defaultRouteInterfaces()
	if err != nil {
		return err
	}
	denied, err := m.currentDenied()
	if err != nil {
		return err
	}
	host := nftrules.Machine{
		VethPrefix: VethPrefix, Transit: m.transit, Peers: peers,
		ServicePorts: m.config.HostServicePorts, ResolverPort: resolverPort, Uplinks: uplinks,
		Denied: denied,
	}
	return errors.Join(m.applyHostRulesLocked(host, force), m.applyHouseholdCapLocked(traffic, force))
}

func (m *Manager) applyHostRulesLocked(host nftrules.Machine, force bool) error {
	if !force && m.hostApplied && sameHostRules(m.appliedHost, host) {
		return nil
	}
	m.hostApplied = false
	if err := nftrules.ApplyMachine(host); err != nil {
		return err
	}
	m.appliedHost, m.hostApplied = host, true
	return nil
}

func (m *Manager) applyHouseholdCapLocked(traffic microvm.TrafficPolicy, force bool) error {
	if !force && m.trafficApplied && m.appliedTraffic == traffic {
		return nil
	}
	m.trafficApplied = false
	if err := applyHouseholdCap(traffic); err != nil {
		return err
	}
	m.appliedTraffic, m.trafficApplied = traffic, true
	return nil
}

func sameHostRules(left, right nftrules.Machine) bool {
	return left.VethPrefix == right.VethPrefix &&
		left.Transit == right.Transit &&
		left.ResolverPort == right.ResolverPort &&
		slices.Equal(left.Peers, right.Peers) &&
		slices.Equal(left.ServicePorts, right.ServicePorts) &&
		slices.Equal(left.Uplinks, right.Uplinks) &&
		slices.Equal(left.Denied, right.Denied)
}

func comparePeerLinks(left, right nftrules.PeerLink) int {
	if order := left.Left.Compare(right.Left); order != 0 {
		return order
	}
	return left.Right.Compare(right.Right)
}

func defaultRouteInterfaces() ([]string, error) {
	routes, err := netlink.RouteList(nil, netlink.FAMILY_V4)
	if err != nil {
		return nil, fmt.Errorf("list host routes: %w", err)
	}
	var uplinks []string
	for _, route := range routes {
		if route.Dst != nil {
			if ones, _ := route.Dst.Mask.Size(); ones != 0 {
				continue
			}
		}
		link, err := netlink.LinkByIndex(route.LinkIndex)
		if err != nil {
			return nil, fmt.Errorf("look up the uplink of the default route: %w", err)
		}
		uplinks = append(uplinks, link.Attrs().Name)
	}
	slices.Sort(uplinks)
	return slices.Compact(uplinks), nil
}

func (m *Manager) SetPublicAddresses(ctx context.Context, addresses []netip.Addr) error {
	public := slices.Clone(addresses)
	slices.SortFunc(public, netip.Addr.Compare)
	public = slices.Compact(public)
	m.mu.Lock()
	unchanged := slices.Equal(public, m.public)
	m.public = public
	m.mu.Unlock()
	if unchanged {
		return nil
	}
	return m.Maintain(ctx)
}

func deniedDestinations(public []netip.Addr) ([]netip.Prefix, error) {
	addresses, err := netlink.AddrList(nil, netlink.FAMILY_V4)
	if err != nil {
		return nil, fmt.Errorf("list host addresses: %w", err)
	}
	protected := nftrules.ProtectedDestinations()
	candidates := make([]netip.Prefix, 0, len(public)+len(addresses))
	for _, address := range public {
		candidates = append(candidates, netip.PrefixFrom(address, address.BitLen()))
	}
	for _, address := range addresses {
		parsed, ok := netip.AddrFromSlice(address.IP.To4())
		if !ok {
			continue
		}
		ones, _ := address.Mask.Size()
		candidates = append(candidates, netip.PrefixFrom(parsed, parsed.BitLen()), netip.PrefixFrom(parsed, ones).Masked())
	}
	denied := slices.Clone(protected)
	for _, candidate := range candidates {
		if !coveredByAny(protected, candidate) {
			denied = append(denied, candidate)
		}
	}
	slices.SortFunc(denied, func(left, right netip.Prefix) int { return strings.Compare(left.String(), right.String()) })
	return slices.Compact(denied), nil
}

func coveredByAny(prefixes []netip.Prefix, candidate netip.Prefix) bool {
	return slices.ContainsFunc(prefixes, func(prefix netip.Prefix) bool {
		return prefix.Bits() <= candidate.Bits() && prefix.Contains(candidate.Addr())
	})
}

func (m *Manager) ReadMeter(_ context.Context, allocation *Allocation) (MeterReading, error) {
	if allocation == nil || allocation.Namespace == "" {
		return MeterReading{}, nil
	}
	ns, err := netns.GetFromName(allocation.Namespace)
	if errors.Is(err, os.ErrNotExist) {
		return MeterReading{}, nil
	}
	if err != nil {
		return MeterReading{}, fmt.Errorf("open network namespace %s: %w", allocation.Namespace, err)
	}
	defer ns.Close()
	counters, err := nftrules.ReadInstanceCounters(int(ns))
	if err != nil {
		return MeterReading{}, err
	}
	byteCount := func(name string) uint64 { return counters[name].Bytes }
	handle, err := netlink.NewHandleAt(ns)
	if err != nil {
		return MeterReading{}, fmt.Errorf("open sandbox namespace netlink handle: %w", err)
	}
	defer handle.Close()
	tap, err := handle.LinkByName(TAPName)
	if isLinkNotFound(err) {
		return MeterReading{}, nil
	}
	if err != nil {
		return MeterReading{}, fmt.Errorf("find guest TAP: %w", err)
	}
	if tap.Attrs().Statistics == nil {
		return MeterReading{}, nil
	}
	statistics := tap.Attrs().Statistics
	return MeterReading{
		InternetEgressBytes:  byteCount(nftrules.CounterInternetEgress),
		InternetIngressBytes: byteCount(nftrules.CounterInternetIngress),
		HostEgressBytes:      byteCount(nftrules.CounterMachineEgress),
		HostIngressBytes:     byteCount(nftrules.CounterMachineIngress),
		TapEgressBytes:       statistics.RxBytes,
		TapIngressBytes:      statistics.TxBytes,
		Available:            true,
	}, nil
}

func (m *Manager) DialGuest(ctx context.Context, allocation Allocation, networkName string, port int) (net.Conn, error) {
	ns, err := netns.GetFromName(allocation.Namespace)
	if err != nil {
		return nil, fmt.Errorf("open network namespace %s: %w", allocation.Namespace, err)
	}
	defer ns.Close()
	var connection net.Conn
	err = inNamespace(ns, func() error {
		dialed, dialErr := (&net.Dialer{}).DialContext(ctx, networkName, net.JoinHostPort(allocation.IP, strconv.Itoa(port)))
		connection = dialed
		return dialErr
	})
	return connection, err
}

func (m *Manager) binding(id string) (PolicyBinding, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	binding, ok := m.bindings[id]
	return binding, ok
}

func isLinkNotFound(err error) bool {
	var notFound netlink.LinkNotFoundError
	return errors.As(err, &notFound) || errors.Is(err, unix.ENODEV)
}

func (m *Manager) bindLocked(binding PolicyBinding) {
	m.unbindLocked(binding.InstanceID)
	m.bindings[binding.InstanceID] = binding
	if transit, err := netip.ParseAddr(binding.TransitSandbox); err == nil {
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
	if transit, err := netip.ParseAddr(previous.TransitSandbox); err == nil && m.transits[transit] == id {
		delete(m.transits, transit)
	}
}
