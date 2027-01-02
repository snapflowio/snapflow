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

//go:build windows

package network

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"sync"

	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/nethost"
)

var _ platformManager = (*Manager)(nil)

type platform struct {
	processMu sync.Mutex
	process   *nethost.Process
	lost      chan struct{}
}

func newPlatform(addressing.Scope) platform {
	return platform{lost: make(chan struct{}, 1)}
}

func (m *Manager) Run(ctx context.Context) {
	defer m.stopProcess(context.WithoutCancel(ctx))
	defer m.stopResolver(context.WithoutCancel(ctx))
	var peers sync.WaitGroup
	peers.Go(func() { m.followPeerChanges(ctx) })
	defer peers.Wait()
	m.superviseProcess(ctx)
}

func (m *Manager) WaitReleased() {}

func (m *Manager) Maintain(ctx context.Context) error {
	if err := m.refreshDenied(); err != nil {
		return err
	}
	if err := m.prepareMachine(ctx, true); err != nil {
		return err
	}
	m.refreshPool(ctx)
	return m.reapplyBindings(ctx)
}

func (m *Manager) Allocate(ctx context.Context, id string) (*addressing.Allocation, error) {
	if err := m.prepareMachine(ctx, false); err != nil {
		return nil, err
	}
	slot, _, err := m.slots.reserve(id)
	if err != nil {
		return nil, err
	}
	allocation, err := m.allocation(slot)
	if err == nil {
		err = m.removeSandbox(ctx, allocation.Namespace)
	}
	if err != nil {
		m.slots.drain(slot, id)
		m.slots.free(slot)
		return nil, err
	}
	return &allocation, nil
}

func (m *Manager) Release(ctx context.Context, id string, allocation *addressing.Allocation) error {
	if allocation == nil || allocation.Namespace == "" {
		return nil
	}
	m.mu.Lock()
	m.unbindLocked(id)
	delete(m.resolved, id)
	resolver := m.resolver
	m.mu.Unlock()
	if resolver != nil {
		resolver.Forget(id)
	}
	if holder, held := m.slots.holder(allocation.Slot); held && holder != id {
		return nil
	}
	if err := m.removeSandbox(ctx, allocation.Namespace); err != nil {
		return fmt.Errorf("release network %s: %w", allocation.Namespace, err)
	}
	if m.slots.drain(allocation.Slot, id) {
		m.slots.free(allocation.Slot)
	}
	m.config.Logger.DebugContext(ctx, "released instance network", "instance_id", id, "namespace", allocation.Namespace)
	return nil
}

func (m *Manager) Reconcile(ctx context.Context, allocations map[string]addressing.Allocation, _ map[string]int) error {
	if err := m.slots.replace(allocations); err != nil {
		return err
	}
	return m.prepareMachine(ctx, true)
}

func (m *Manager) DialGuest(ctx context.Context, allocation addressing.Allocation, networkName string, port int) (net.Conn, error) {
	client, err := m.client()
	if err != nil {
		return nil, err
	}
	return client.DialGuest(ctx, allocation.Namespace, networkName, uint16(port))
}

func machineAddresses() ([]netip.Prefix, error) {
	addresses, err := net.InterfaceAddrs()
	if err != nil {
		return nil, fmt.Errorf("list machine addresses: %w", err)
	}
	prefixes := make([]netip.Prefix, 0, len(addresses))
	for _, address := range addresses {
		prefix, err := netip.ParsePrefix(address.String())
		if err != nil {
			return nil, errors.Join(fmt.Errorf("parse machine address %q", address), err)
		}
		if prefix.Addr().Is4() {
			prefixes = append(prefixes, prefix)
		}
	}
	return prefixes, nil
}
