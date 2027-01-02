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

//go:build linux

package network

import (
	"context"
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netns"
)

func (m *Manager) ensureInspector(ctx context.Context, namespace string) error {
	m.mu.Lock()
	_, running := m.inspectors[namespace]
	m.mu.Unlock()
	if running {
		return nil
	}
	inspector, err := startStratumInspector(ctx, namespace, m.config.Logger)
	if err != nil {
		return err
	}
	m.mu.Lock()
	m.inspectors[namespace] = inspector
	m.mu.Unlock()
	return nil
}

func (m *Manager) stopInspector(namespace string) error {
	m.mu.Lock()
	inspector, running := m.inspectors[namespace]
	delete(m.inspectors, namespace)
	m.mu.Unlock()
	if !running {
		return nil
	}
	return inspector.Stop()
}

func (m *Manager) stratumQueue(namespace string) *uint16 {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, running := m.inspectors[namespace]; !running {
		return nil
	}
	queue := stratumQueue
	return &queue
}

func (m *Manager) guardNamespace(allocation *addressing.Allocation) (netns.NsHandle, bool, error) {
	if allocation == nil || allocation.Namespace == "" {
		return netns.None(), false, nil
	}
	ns, err := netns.GetFromName(allocation.Namespace)
	if errors.Is(err, os.ErrNotExist) {
		return netns.None(), false, nil
	}
	if err != nil {
		return netns.None(), false, fmt.Errorf("open network namespace %s: %w", allocation.Namespace, err)
	}
	return ns, true, nil
}

func (m *Manager) ReadConnections(_ context.Context, allocation *addressing.Allocation) ([]microvm.ConnectionRecord, error) {
	ns, found, err := m.guardNamespace(allocation)
	if err != nil || !found {
		return nil, err
	}
	defer ns.Close()
	return nftrules.ReadConnectionRecords(int(ns))
}

func (m *Manager) ReadGuard(_ context.Context, allocation *addressing.Allocation) (microvm.GuardReading, error) {
	ns, found, err := m.guardNamespace(allocation)
	if err != nil || !found {
		return microvm.GuardReading{}, err
	}
	defer ns.Close()
	counters, err := nftrules.ReadInstanceCounters(int(ns))
	if err != nil {
		return microvm.GuardReading{}, err
	}
	endpoints, err := nftrules.ReadEndpoints(int(ns), nftrules.SetRecentEndpoints)
	if err != nil {
		return microvm.GuardReading{}, err
	}
	miningFlows, err := nftrules.ReadEndpoints(int(ns), nftrules.SetMiningFlows)
	if err != nil {
		return microvm.GuardReading{}, err
	}
	connections, err := nftrules.ReadConnectionRecords(int(ns))
	if err != nil {
		return microvm.GuardReading{}, err
	}
	summary := netpolicy.SummarizeEndpoints(endpoints)
	summary.MiningPortFlows = len(miningFlows)
	reading := microvm.GuardReading{
		Counters: guardCounters(counters), Endpoints: summary, Connections: connections, Available: true,
	}
	m.mu.Lock()
	if inspector, ok := m.inspectors[allocation.Namespace]; ok {
		reading.StratumHits = inspector.hits.Load()
	}
	resolver := m.resolver
	m.mu.Unlock()
	if id, held := m.slots.holder(allocation.Slot); held && resolver != nil {
		reading.Resolver = resolver.Reading(id)
	}
	return reading, nil
}

func guardCounters(counters map[string]nftrules.CounterReading) microvm.GuardCounters {
	packets := func(name string) uint64 { return counters[name].Packets }
	return microvm.GuardCounters{
		PacketsLimited:       packets(nftrules.CounterPacketsLimited),
		NewConnectionLimited: packets(nftrules.CounterNewConnectionLimited),
		DestinationLimited:   packets(nftrules.CounterDestinationLimited),
		ConnectionCapped:     packets(nftrules.CounterConnectionCapped),
		UDPLimited:           packets(nftrules.CounterUDPLimited),
		ICMPLimited:          packets(nftrules.CounterICMPLimited),
		SMTPBlocked:          packets(nftrules.CounterSMTPBlocked),
		DoTBlocked:           packets(nftrules.CounterDoTBlocked),
		PoolBlocked:          packets(nftrules.CounterPoolBlocked),
		ReflectionBlocked:    packets(nftrules.CounterReflectionBlocked),
		BruteForce:           packets(nftrules.CounterBruteForce),
		TCPAttempts:          packets(nftrules.CounterTCPAttempts),
		TCPRefused:           packets(nftrules.CounterTCPRefused),
	}
}
