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
	"net/netip"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/network/shaping"
	"github.com/snapflowio/microvm-go/internal/network/usernet"
)

func (m *Manager) enforceBinding(ctx context.Context, binding PolicyBinding, peers []netip.Addr) error {
	client, err := m.client()
	if err != nil {
		return err
	}
	sandbox, err := m.sandboxRules(binding, m.resolvedResetPending(binding.InstanceID))
	if err != nil {
		return err
	}
	sandbox.Peers = peers
	m.mu.Lock()
	traffic := sandboxTrafficFor(m.traffic, binding.Policy)
	m.mu.Unlock()
	revocation := m.updateResolvedPolicy(binding, sandbox.Policy.Allowed)
	sandbox.Policy.WithdrawnResolved = revocation.addresses
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), processCallTimeout)
	defer cancel()
	if err := client.Configure(ctx, usernet.SandboxRequest{
		Name: binding.Namespace, Sandbox: sandbox,
		Upload: linkShape(traffic.Upload), Download: linkShape(traffic.Download),
		RevokeResolved: revocation.resolved, WithdrawnRanges: revocation.withdrawn,
	}); err != nil {
		return fmt.Errorf("configure network %s: %w", binding.Namespace, err)
	}
	m.settleRevocation(binding.InstanceID)
	return nil
}

func linkShape(link shaping.Link) usernet.Shape {
	return usernet.Shape{BitsPerSecond: link.Bps, BurstBytes: link.BurstBytes}
}

func machineUpload(traffic microvm.TrafficPolicy) usernet.Shape {
	return usernet.Shape{BitsPerSecond: traffic.MachineUploadBPS, BurstBytes: traffic.BurstBytes}
}

func (m *Manager) admitResolved(binding PolicyBinding, entries []netpolicy.ResolvedAddress) error {
	client, err := m.client()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), processCallTimeout)
	defer cancel()
	return client.AllowResolved(ctx, binding.Namespace, entries)
}

func (m *Manager) applyMachine(ctx context.Context, _ bool) error {
	client, err := m.client()
	if errors.Is(err, errProcessStopped) {
		return nil
	}
	if err != nil {
		return err
	}
	m.mu.Lock()
	traffic := m.traffic
	m.mu.Unlock()
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), processCallTimeout)
	defer cancel()
	return client.LimitUpload(ctx, machineUpload(traffic))
}

func (m *Manager) removeSandbox(ctx context.Context, name string) error {
	client, err := m.client()
	if errors.Is(err, errProcessStopped) {
		return nil
	}
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), processCallTimeout)
	defer cancel()
	return client.Remove(ctx, name)
}

func (m *Manager) readNetwork(ctx context.Context, allocation *addressing.Allocation) (usernet.Reading, bool, error) {
	if allocation == nil || allocation.Namespace == "" {
		return usernet.Reading{}, false, nil
	}
	client, err := m.client()
	if errors.Is(err, errProcessStopped) {
		return usernet.Reading{}, false, nil
	}
	if err != nil {
		return usernet.Reading{}, false, err
	}
	ctx, cancel := context.WithTimeout(ctx, processCallTimeout)
	defer cancel()
	reading, err := client.Read(ctx, allocation.Namespace)
	if errors.Is(err, usernet.ErrSandboxUnknown) {
		return usernet.Reading{}, false, nil
	}
	if err != nil {
		return usernet.Reading{}, false, fmt.Errorf("read network %s: %w", allocation.Namespace, err)
	}
	return reading, true, nil
}

func (m *Manager) ReadMeter(ctx context.Context, allocation *addressing.Allocation) (addressing.MeterReading, error) {
	reading, found, err := m.readNetwork(ctx, allocation)
	if err != nil || !found {
		return addressing.MeterReading{}, err
	}
	return addressing.MeterReading{
		InternetEgressBytes:  reading.Meter.InternetEgressBytes,
		InternetIngressBytes: reading.Meter.InternetIngressBytes,
		MachineEgressBytes:   reading.Meter.MachineEgressBytes,
		MachineIngressBytes:  reading.Meter.MachineIngressBytes,
		PeerBytes:            reading.Meter.PeerBytes,
		TapEgressBytes:       reading.Meter.LinkEgressBytes,
		TapIngressBytes:      reading.Meter.LinkIngressBytes,
		Available:            true,
	}, nil
}

func (m *Manager) ReadConnections(ctx context.Context, allocation *addressing.Allocation) ([]microvm.ConnectionRecord, error) {
	reading, _, err := m.readNetwork(ctx, allocation)
	return reading.Guard.Connections, err
}

func (m *Manager) ReadGuard(ctx context.Context, allocation *addressing.Allocation) (microvm.GuardReading, error) {
	reading, found, err := m.readNetwork(ctx, allocation)
	if err != nil || !found {
		return microvm.GuardReading{}, err
	}
	m.mu.Lock()
	resolver := m.resolver
	m.mu.Unlock()
	if id, held := m.slots.holder(allocation.Slot); held && resolver != nil {
		reading.Guard.Resolver = resolver.Reading(id)
	}
	return reading.Guard, nil
}
