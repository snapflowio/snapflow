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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netlink"
)

func (m *Manager) Maintain(ctx context.Context) error {
	if err := m.refreshDenied(); err != nil {
		return err
	}
	if err := m.ensureMachine(ctx, true); err != nil {
		return err
	}
	firewallErr := m.ensureFirewall(ctx)
	m.retryTeardowns()
	m.signalRefill()
	m.refreshPool(ctx)
	return errors.Join(firewallErr, m.reapplyBindings(ctx))
}

func (m *Manager) RemoveMachine(ctx context.Context) error {
	m.stopResolver(ctx)
	return errors.Join(nftrules.RemoveMachine(m.scope.MachineTable), m.firewall.remove(ctx))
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

func (m *Manager) applyMachine(_ context.Context, force bool) error {
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	m.mu.Lock()
	environments := m.environmentAddressesLocked()
	traffic := m.traffic
	m.mu.Unlock()
	uplinks, err := defaultRouteInterfaces()
	if err != nil {
		return err
	}
	protected, err := m.currentProtected()
	if err != nil {
		return err
	}
	machine := nftrules.Machine{
		Table: m.scope.MachineTable, VethPrefix: m.scope.VethPrefix, Transit: m.scope.Transit, Environments: environments,
		ServicePorts: m.config.MachineServicePorts, ResolverPort: m.scope.ResolverPort, Uplinks: uplinks,
		Denied: protected.denied, WebOnly: protected.webOnly,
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
	if !m.scope.SharesUpload {
		return nil
	}
	if !force && m.trafficApplied && m.appliedTraffic == traffic {
		return nil
	}
	m.trafficApplied = false
	if err := applyMachineUploadCap(m.scope.VethPrefix, traffic); err != nil {
		return err
	}
	m.appliedTraffic, m.trafficApplied = traffic, true
	return nil
}

func sameMachineRules(left, right nftrules.Machine) bool {
	return left.Table == right.Table &&
		left.VethPrefix == right.VethPrefix &&
		left.Transit == right.Transit &&
		left.ResolverPort == right.ResolverPort &&
		slices.EqualFunc(left.Environments, right.Environments, slices.Equal) &&
		slices.Equal(left.ServicePorts, right.ServicePorts) &&
		slices.Equal(left.Uplinks, right.Uplinks) &&
		slices.Equal(left.Denied, right.Denied) &&
		slices.Equal(left.WebOnly, right.WebOnly)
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

func machineAddresses() ([]netip.Prefix, error) {
	addresses, err := netlink.AddrList(nil, netlink.FAMILY_V4)
	if err != nil {
		return nil, fmt.Errorf("list machine addresses: %w", err)
	}
	prefixes := make([]netip.Prefix, 0, len(addresses))
	for _, address := range addresses {
		parsed, ok := netip.AddrFromSlice(address.IP.To4())
		if !ok {
			continue
		}
		ones, _ := address.Mask.Size()
		prefixes = append(prefixes, netip.PrefixFrom(parsed, ones))
	}
	return prefixes, nil
}

func (m *Manager) environmentAddressesLocked() [][]netip.Addr {
	environments := make([][]netip.Addr, 0, len(m.environmentMembers))
	for _, members := range m.environmentMembers {
		addresses := make([]netip.Addr, 0, len(members))
		for _, instanceID := range members {
			if address, reachable := m.environmentAddressLocked(instanceID); reachable {
				addresses = append(addresses, address)
			}
		}
		if len(addresses) > 1 {
			slices.SortFunc(addresses, netip.Addr.Compare)
			environments = append(environments, addresses)
		}
	}
	slices.SortFunc(environments, func(left, right []netip.Addr) int { return left[0].Compare(right[0]) })
	return environments
}
