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
	"strings"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

func (m *Manager) ensureMachine(ctx context.Context, force bool) error {
	if err := m.applyMachine(ctx, force); err != nil {
		return err
	}
	if err := m.ensureResolver(ctx); err != nil {
		return fmt.Errorf("start the sandbox DNS guard; sandbox networking stays off without it: %w", err)
	}
	return nil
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
	addresses, err := machineAddresses()
	if err != nil {
		return nil, err
	}
	protected := netpolicy.ProtectedDestinations()
	candidates := make([]netip.Prefix, 0, len(public)+len(addresses))
	for _, address := range public {
		candidates = append(candidates, netip.PrefixFrom(address, address.BitLen()))
	}
	for _, address := range addresses {
		candidates = append(candidates, netip.PrefixFrom(address.Addr(), address.Addr().BitLen()), address.Masked())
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

func (m *Manager) refreshDenied() error {
	m.mu.Lock()
	public := m.public
	m.mu.Unlock()
	denied, err := deniedDestinations(public)
	if err != nil {
		return err
	}
	m.applyMu.Lock()
	defer m.applyMu.Unlock()
	m.mu.Lock()
	defer m.mu.Unlock()
	if !slices.Equal(denied, m.denied) {
		m.denied = denied
		m.markUnenforcedLocked()
	}
	return nil
}

func (m *Manager) markUnenforcedLocked() {
	for instanceID := range m.bindings {
		m.unenforced[instanceID] = struct{}{}
	}
}

func (m *Manager) reapplyBindings(ctx context.Context) error {
	m.mu.Lock()
	instanceIDs := slices.Collect(maps.Keys(m.unenforced))
	m.mu.Unlock()
	var failures []error
	for _, instanceID := range instanceIDs {
		if err := m.applyBinding(ctx, instanceID); err != nil {
			failures = append(failures, fmt.Errorf("instance %s: %w", instanceID, err))
		}
	}
	return errors.Join(failures...)
}
