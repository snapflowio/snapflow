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
	"net"
	"net/netip"
	"slices"

	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netlink"
	"github.com/vishvananda/netns"
)

func (m *Manager) ApplyEgressPolicy(_ context.Context, binding PolicyBinding) error {
	if binding.Namespace == "" {
		return errors.New("instance network namespace is required for egress policy enforcement")
	}
	m.mu.Lock()
	m.bindLocked(binding)
	m.mu.Unlock()
	return errors.Join(m.applyBinding(binding.InstanceID), m.applyMachine(false))
}

func (m *Manager) RemoveEgressPolicy(_ context.Context, instanceID string) error {
	m.mu.Lock()
	m.unbindLocked(instanceID)
	delete(m.resolved, instanceID)
	m.mu.Unlock()
	return m.applyMachine(false)
}

func (m *Manager) ReconcileEgressPolicies(_ context.Context, bindings []PolicyBinding) error {
	m.mu.Lock()
	m.bindings = make(map[string]PolicyBinding, len(bindings))
	m.unenforced = make(map[string]struct{}, len(bindings))
	m.transits = make(map[netip.Addr]string, len(bindings))
	for _, binding := range bindings {
		m.bindLocked(binding)
	}
	m.mu.Unlock()
	var failures []error
	for _, binding := range bindings {
		if err := m.applyBinding(binding.InstanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", binding.InstanceID, err))
		}
	}
	return errors.Join(append(failures, m.applyMachine(false))...)
}

func (m *Manager) applyBinding(instanceID string) error {
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	binding, bound := m.binding(instanceID)
	if !bound {
		return nil
	}
	err := m.enforceBinding(binding)
	m.mu.Lock()
	defer m.mu.Unlock()
	if current, stillBound := m.bindings[instanceID]; stillBound && current.Namespace == binding.Namespace {
		if err != nil {
			m.unenforced[instanceID] = struct{}{}
		} else {
			delete(m.unenforced, instanceID)
		}
	}
	return err
}

func (m *Manager) enforceBinding(binding PolicyBinding) error {
	ns, err := netns.GetFromName(binding.Namespace)
	if err != nil {
		return fmt.Errorf("open network namespace %s: %w", binding.Namespace, err)
	}
	defer ns.Close()
	return errors.Join(m.applySandboxRules(ns, binding, true), m.applySandboxShaping(ns, binding))
}

func (m *Manager) applySandboxShaping(ns netns.NsHandle, binding PolicyBinding) error {
	handle, err := netlink.NewHandleAt(ns)
	if err != nil {
		return fmt.Errorf("open sandbox namespace netlink handle: %w", err)
	}
	defer handle.Close()
	m.mu.Lock()
	traffic := sandboxTrafficFor(m.traffic, binding.Policy)
	m.mu.Unlock()
	return applySandboxShaping(handle, traffic)
}

func (m *Manager) applySandboxRules(ns netns.NsHandle, binding PolicyBinding, bound bool) error {
	sandbox, err := m.sandboxRules(binding, m.resolvedResetPending(binding.InstanceID))
	if err != nil {
		return err
	}
	if !bound {
		return nftrules.ApplyInstance(int(ns), sandbox)
	}
	revocation := m.updateResolvedPolicy(binding, sandbox.Policy.Allowed)
	sandbox.Policy.WithdrawnResolved = revocation.addresses
	if err := nftrules.ApplyInstance(int(ns), sandbox); err != nil {
		return err
	}
	if err := nftrules.RevokeFlows(int(ns), sandbox, revocation.resolved, revocation.withdrawn); err != nil {
		return err
	}
	m.settleRevocation(binding.InstanceID)
	return nil
}

func (m *Manager) sandboxRules(binding PolicyBinding, resetResolved bool) (nftrules.Instance, error) {
	mac, err := net.ParseMAC(GuestMAC)
	if err != nil {
		return nftrules.Instance{}, fmt.Errorf("parse guest MAC: %w", err)
	}
	transit, err := netip.ParseAddr(binding.TransitInstance)
	if err != nil {
		return nftrules.Instance{}, fmt.Errorf("parse transit address %q: %w", binding.TransitInstance, err)
	}
	peers := make([]netip.Addr, 0, len(binding.PeerTransits))
	for _, peer := range binding.PeerTransits {
		address, err := netip.ParseAddr(peer)
		if err != nil || !m.transit.Contains(address) {
			return nftrules.Instance{}, fmt.Errorf("linked peer address %q is not a sandbox transit address", peer)
		}
		peers = append(peers, address)
	}
	allowed := make([]netip.Prefix, 0, len(binding.Policy.AllowedCIDRs))
	for _, cidr := range binding.Policy.AllowedCIDRs {
		prefix, err := netip.ParsePrefix(cidr)
		if err != nil {
			return nftrules.Instance{}, fmt.Errorf("parse allowed destination %q: %w", cidr, err)
		}
		allowed = append(allowed, prefix)
	}
	denied, err := m.currentDenied()
	if err != nil {
		return nftrules.Instance{}, err
	}
	machineTransit, err := netip.ParseAddr(binding.TransitMachine)
	if err != nil {
		return nftrules.Instance{}, fmt.Errorf("parse machine transit address %q: %w", binding.TransitMachine, err)
	}
	m.mu.Lock()
	traffic := sandboxTrafficFor(m.traffic, binding.Policy)
	pool := slices.Clone(m.pool)
	resolvers := slices.Clone(m.resolvers)
	resolverPort := m.resolverPort()
	m.mu.Unlock()
	return nftrules.Instance{
		Limits: nftrules.Limits{
			Enforce:                 traffic.enforce,
			PacketsPerSecond:        traffic.packetsPerSecond,
			NewConnectionsPerSecond: traffic.newConnectionsPerSecond,
			MaxConnections:          traffic.maxConnections,
		},
		PoolAddresses: pool,
		Resolvers:     resolvers,
		ResolverPort:  resolverPort,
		StratumQueue:  m.stratumQueue(binding.Namespace),
		TAP:           TAPName, Uplink: namespaceUplink, GuestMAC: mac,
		GuestIP: netip.MustParseAddr(GuestIP), TransitIP: transit,
		Denied: denied, Peers: peers,
		ServicePorts:   m.config.MachineServicePorts,
		Gateway:        netip.MustParseAddr(GatewayIP),
		TransitMachine: machineTransit,
		Policy: nftrules.Policy{
			BlockAll:      binding.Policy.BlockAll,
			Allowed:       allowed,
			Restricted:    len(binding.Policy.AllowedDomains) > 0,
			ResetResolved: resetResolved,
		},
	}, nil
}

func (m *Manager) currentDenied() ([]netip.Prefix, error) {
	m.mu.Lock()
	denied, public := m.denied, m.public
	m.mu.Unlock()
	if denied != nil {
		return denied, nil
	}
	computed, err := deniedDestinations(public)
	if err != nil {
		return nil, err
	}
	m.mu.Lock()
	m.denied = computed
	m.mu.Unlock()
	return computed, nil
}
