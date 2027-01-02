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
	"net/netip"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
)

type environmentMembership struct {
	environment string
	names       []string
}

func (m *Manager) SetEnvironments(ctx context.Context, environments []microvm.Environment) error {
	if err := microvm.ValidateEnvironments(environments); err != nil {
		return fmt.Errorf("validate environments: %w", err)
	}
	memberships := make(map[string]environmentMembership)
	members := make(map[string][]string, len(environments))
	for _, environment := range environments {
		for _, member := range environment.Members {
			memberships[member.InstanceID] = environmentMembership{environment: environment.ID, names: slices.Clone(member.Names)}
			members[environment.ID] = append(members[environment.ID], member.InstanceID)
		}
	}
	m.mu.Lock()
	m.memberships, m.environmentMembers = memberships, members
	m.mu.Unlock()
	return errors.Join(m.applyMachine(ctx, false), m.syncPeers(ctx))
}

func (m *Manager) syncPeers(ctx context.Context) error {
	m.mu.Lock()
	var outdated []string
	for instanceID := range m.bindings {
		if !slices.Equal(m.peersLocked(instanceID), m.appliedPeers[instanceID]) {
			outdated = append(outdated, instanceID)
		}
	}
	m.mu.Unlock()
	var failures []error
	for _, instanceID := range outdated {
		if err := m.applyBinding(ctx, instanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", instanceID, err))
		}
	}
	return errors.Join(failures...)
}

func (m *Manager) signalPeerChange() {
	select {
	case m.peerChange <- struct{}{}:
	default:
	}
}

func (m *Manager) followPeerChanges(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-m.peerChange:
			m.syncPeersBestEffort(ctx)
		}
	}
}

func (m *Manager) syncPeersBestEffort(ctx context.Context) {
	if err := m.syncPeers(ctx); err != nil {
		m.config.Logger.WarnContext(ctx, "could not update the environment peers of every instance; network maintenance retries", "error", err)
	}
}

func (m *Manager) peers(instanceID string) []netip.Addr {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.peersLocked(instanceID)
}

func (m *Manager) peersLocked(instanceID string) []netip.Addr {
	membership, member := m.memberships[instanceID]
	if _, reachable := m.environmentAddressLocked(instanceID); !member || !reachable {
		return nil
	}
	var peers []netip.Addr
	for _, peerID := range m.environmentMembers[membership.environment] {
		if peerID == instanceID {
			continue
		}
		if address, reachable := m.environmentAddressLocked(peerID); reachable {
			peers = append(peers, address)
		}
	}
	slices.SortFunc(peers, netip.Addr.Compare)
	return peers
}

func (m *Manager) environmentAddressLocked(instanceID string) (netip.Addr, bool) {
	binding, bound := m.bindings[instanceID]
	if !bound || binding.Policy.BlockAll {
		return netip.Addr{}, false
	}
	address, err := netip.ParseAddr(binding.TransitInstance)
	if err != nil || !m.scope.Transit.Contains(address) || m.transits[address] != instanceID {
		return netip.Addr{}, false
	}
	return address, true
}

func (m *Manager) lookupEnvironment(instanceID, name string) ([]netip.Addr, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	membership, member := m.memberships[instanceID]
	if !member {
		return nil, false
	}
	var addresses []netip.Addr
	known := false
	for _, peerID := range m.environmentMembers[membership.environment] {
		if !slices.Contains(m.memberships[peerID].names, name) {
			continue
		}
		known = true
		if peerID == instanceID {
			addresses = append(addresses, netip.MustParseAddr(addressing.GuestIP))
			continue
		}
		if address, reachable := m.environmentAddressLocked(peerID); reachable {
			addresses = append(addresses, address)
		}
	}
	return addresses, known
}
