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
	"cmp"
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"os"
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
	appliedMachine         nftrules.Machine
	machineApplied         bool
	appliedTraffic         microvm.TrafficPolicy
	trafficApplied         bool
	failedTeardowns        map[int]Allocation
}

func NewManager(config Config) *Manager {
	transit := netip.MustParsePrefix(defaultTransit).Masked()
	return &Manager{
		config:               config,
		namespaces:           cmp.Or(config.NamespacePrefix, NamespacePrefix),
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

func (m *Manager) Transit() netip.Prefix {
	return m.transit
}

func (m *Manager) Capacity() int64 {
	return int64(max(slotCapacity(m.transit)-m.config.PoolSize, 0))
}

func (m *Manager) allocation(slot int) (Allocation, error) {
	return allocationFor(m.namespaces, slot, m.transit, defaultResolver)
}

func (m *Manager) Allocate(ctx context.Context, id string) (*Allocation, error) {
	if err := m.ensureMachineReady(ctx); err != nil {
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
	if err := m.capVethUpload(allocation.MachineVeth); err != nil {
		return err
	}
	if err := m.ensureInspector(ctx, allocation.Namespace); err != nil {
		m.config.Logger.WarnContext(ctx, "could not start stratum inspection; sandbox traffic is not inspected", "namespace", allocation.Namespace, "error", err)
	}
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	binding, bound := m.binding(id)
	if !bound {
		binding = PolicyBinding{
			InstanceID: id, Namespace: allocation.Namespace,
			TransitInstance: allocation.TransitInstance, TransitMachine: allocation.TransitMachine,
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
	m.config.Logger.DebugContext(ctx, "released instance network", "instance_id", id, "namespace", allocation.Namespace)
	return m.applyMachine(false)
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
	m.config.Logger.DebugContext(ctx, "reassigned instance network", "from", from, "to", instanceID, "namespace", allocation.Namespace)
	return allocation, nil
}

func (m *Manager) Reconcile(ctx context.Context, allocations map[string]Allocation, owners map[string]int) error {
	if err := m.slots.replace(allocations); err != nil {
		return err
	}
	if err := m.ensureMachine(ctx, true); err != nil {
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
		expectedVeths[allocation.MachineVeth] = struct{}{}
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

func removeOrphans(prefix string, namespaces, veths map[string]struct{}) []error {
	var failures []error
	names, err := ListNamespaces(prefix)
	if err != nil {
		failures = append(failures, err)
	}
	for _, name := range names {
		if _, expected := namespaces[name]; expected {
			continue
		}
		if err := DeleteNamespace(name); err != nil {
			failures = append(failures, err)
		}
	}
	links, err := netlink.LinkList()
	if err != nil {
		return append(failures, fmt.Errorf("list machine links: %w", err))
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
		MachineEgressBytes:   byteCount(nftrules.CounterMachineEgress),
		MachineIngressBytes:  byteCount(nftrules.CounterMachineIngress),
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
	err = InNamespace(ns, func() error {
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
	if transit, err := netip.ParseAddr(previous.TransitInstance); err == nil && m.transits[transit] == id {
		delete(m.transits, transit)
	}
}
