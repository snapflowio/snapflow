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
	"net/netip"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netlink"
)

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
	if err := m.ensureMachine(ctx, true); err != nil {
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

func (m *Manager) ensureMachineReady(ctx context.Context) error {
	if err := m.ensureMachine(ctx, false); err != nil {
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
		return fmt.Errorf("integrate with the machine firewall; new sandbox networks stay off until it succeeds: %w", err)
	}
	return nil
}

func (m *Manager) ensureMachine(ctx context.Context, force bool) error {
	if err := m.applyMachine(force); err != nil {
		return err
	}
	if err := m.ensureResolver(ctx); err != nil {
		return fmt.Errorf("start the sandbox DNS guard; sandbox networking stays off without it: %w", err)
	}
	return nil
}

func (m *Manager) applyMachine(force bool) error {
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	m.mu.Lock()
	var peers []nftrules.PeerLink
	for _, binding := range m.bindings {
		own, ownErr := netip.ParseAddr(binding.TransitInstance)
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
	machine := nftrules.Machine{
		VethPrefix: VethPrefix, Transit: m.transit, Peers: peers,
		ServicePorts: m.config.MachineServicePorts, ResolverPort: resolverPort, Uplinks: uplinks,
		Denied: denied,
	}
	return errors.Join(m.applyMachineRulesLocked(machine, force), m.applyMachineUploadCapLocked(traffic, force))
}

func (m *Manager) applyMachineRulesLocked(machine nftrules.Machine, force bool) error {
	if !force && m.machineApplied && sameMachineRules(m.appliedMachine, machine) {
		return nil
	}
	m.machineApplied = false
	if err := nftrules.ApplyMachine(machine); err != nil {
		return err
	}
	m.appliedMachine, m.machineApplied = machine, true
	return nil
}

func (m *Manager) applyMachineUploadCapLocked(traffic microvm.TrafficPolicy, force bool) error {
	if !force && m.trafficApplied && m.appliedTraffic == traffic {
		return nil
	}
	m.trafficApplied = false
	if err := applyMachineUploadCap(traffic); err != nil {
		return err
	}
	m.appliedTraffic, m.trafficApplied = traffic, true
	return nil
}

func sameMachineRules(left, right nftrules.Machine) bool {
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
		return nil, fmt.Errorf("list machine routes: %w", err)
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
		return nil, fmt.Errorf("list machine addresses: %w", err)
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
