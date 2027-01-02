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
	"net"
	"net/netip"
	"slices"

	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/dnsguard"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

func (m *Manager) ApplyEgressPolicy(ctx context.Context, binding PolicyBinding) error {
	if binding.Namespace == "" {
		return errors.New("instance network namespace is required for egress policy enforcement")
	}
	m.mu.Lock()
	m.bindLocked(binding)
	m.mu.Unlock()
	err := errors.Join(m.applyBinding(ctx, binding.InstanceID), m.applyMachine(ctx, false))
	m.signalPeerChange()
	return err
}

func (m *Manager) RemoveEgressPolicy(ctx context.Context, instanceID string) {
	m.mu.Lock()
	m.unbindLocked(instanceID)
	delete(m.resolved, instanceID)
	m.mu.Unlock()
	m.refreshMachineRules(ctx)
	m.syncPeersBestEffort(ctx)
}

func (m *Manager) refreshMachineRules(ctx context.Context) {
	if err := m.applyMachine(ctx, false); err != nil {
		m.config.Logger.WarnContext(ctx, "could not refresh the machine network rules after a sandbox left; network maintenance retries it", "error", err)
	}
}

func (m *Manager) ReconcileEgressPolicies(ctx context.Context, bindings []PolicyBinding) error {
	m.mu.Lock()
	m.bindings = make(map[string]PolicyBinding, len(bindings))
	m.unenforced = make(map[string]struct{}, len(bindings))
	m.appliedPeers = make(map[string][]netip.Addr)
	m.transits = make(map[netip.Addr]string, len(bindings))
	for _, binding := range bindings {
		m.bindLocked(binding)
	}
	m.mu.Unlock()
	var failures []error
	for _, binding := range bindings {
		if err := m.applyBinding(ctx, binding.InstanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", binding.InstanceID, err))
		}
	}
	return errors.Join(append(failures, m.applyMachine(ctx, false))...)
}

func (m *Manager) applyBinding(ctx context.Context, instanceID string) error {
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	binding, bound := m.binding(instanceID)
	if !bound {
		return nil
	}
	peers := m.peers(instanceID)
	err := m.enforceBinding(ctx, binding, peers)
	m.mu.Lock()
	defer m.mu.Unlock()
	if current, stillBound := m.bindings[instanceID]; stillBound && current.Namespace == binding.Namespace {
		if err != nil {
			m.unenforced[instanceID] = struct{}{}
		} else {
			delete(m.unenforced, instanceID)
			m.appliedPeers[instanceID] = peers
		}
	}
	return err
}

func (m *Manager) sandboxRules(binding PolicyBinding, resetResolved bool) (netpolicy.Sandbox, error) {
	mac, err := net.ParseMAC(addressing.GuestMAC)
	if err != nil {
		return netpolicy.Sandbox{}, fmt.Errorf("parse guest MAC: %w", err)
	}
	transit, err := netip.ParseAddr(binding.TransitInstance)
	if err != nil {
		return netpolicy.Sandbox{}, fmt.Errorf("parse transit address %q: %w", binding.TransitInstance, err)
	}
	allowed := make([]netip.Prefix, 0, len(binding.Policy.AllowedCIDRs))
	for _, cidr := range binding.Policy.AllowedCIDRs {
		prefix, err := netip.ParsePrefix(cidr)
		if err != nil {
			return netpolicy.Sandbox{}, fmt.Errorf("parse allowed destination %q: %w", cidr, err)
		}
		allowed = append(allowed, prefix)
	}
	protected, err := m.currentProtected()
	if err != nil {
		return netpolicy.Sandbox{}, err
	}
	machineTransit, err := netip.ParseAddr(binding.TransitMachine)
	if err != nil {
		return netpolicy.Sandbox{}, fmt.Errorf("parse machine transit address %q: %w", binding.TransitMachine, err)
	}
	m.mu.Lock()
	traffic := sandboxTrafficFor(m.traffic, binding.Policy)
	pool := slices.Clone(m.pool)
	resolvers := slices.Clone(m.resolvers)
	m.mu.Unlock()
	return netpolicy.Sandbox{
		Limits: netpolicy.Limits{
			Enforce:                 traffic.Enforce,
			PacketsPerSecond:        traffic.PacketsPerSecond,
			NewConnectionsPerSecond: traffic.NewConnectionsPerSecond,
			MaxConnections:          traffic.MaxConnections,
		},
		PoolAddresses: pool,
		Resolvers:     resolvers,
		ResolverPort:  dnsguard.ResolverGuardPort,
		TAP:           addressing.TAPName, Uplink: addressing.NamespaceUplink, GuestMAC: mac,
		GuestIP: netip.MustParseAddr(addressing.GuestIP), TransitIP: transit,
		Denied:         protected.denied,
		WebOnly:        protected.webOnly,
		ServicePorts:   m.config.MachineServicePorts,
		Gateway:        netip.MustParseAddr(addressing.GatewayIP),
		TransitMachine: machineTransit,
		Policy: netpolicy.Egress{
			BlockAll:      binding.Policy.BlockAll,
			Allowed:       allowed,
			Restricted:    len(binding.Policy.AllowedDomains) > 0,
			ResetResolved: resetResolved,
		},
	}, nil
}

func (m *Manager) currentProtected() (*protectedDestinations, error) {
	m.mu.Lock()
	protected, public, edges := m.protected, m.public, m.edges
	m.mu.Unlock()
	if protected != nil {
		return protected, nil
	}
	computed, err := protectDestinations(public, edges)
	if err != nil {
		return nil, err
	}
	m.mu.Lock()
	m.protected = computed
	m.mu.Unlock()
	return computed, nil
}
