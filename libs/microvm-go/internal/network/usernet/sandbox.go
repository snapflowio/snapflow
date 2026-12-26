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

package usernet

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"maps"
	"net"
	"net/netip"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"golang.org/x/time/rate"
)

const (
	outboundQueue    = 512
	sweepInterval    = 10 * time.Second
	secondsPerMinute = 60
	concurrentEchoes = 64
)

type connectionKey struct {
	protocol uint8
	remote   netip.AddrPort
}

type Sandbox struct {
	router   *Router
	logger   *slog.Logger
	context  context.Context
	cancel   context.CancelFunc
	tcp      *tcpStack
	outbound chan []byte
	echoes   chan struct{}
	queries  chan struct{}
	upload   *rate.Limiter
	download *rate.Limiter
	serving  sync.Mutex

	miningPorts    []uint16
	sensitivePorts []uint16

	mu              sync.Mutex
	policy          netpolicy.Sandbox
	resolved        map[netip.Addr]time.Time
	flows           map[flowKey]*flow
	link            net.Conn
	meter           Meter
	guard           microvm.GuardCounters
	stratumHits     uint64
	packets         *rate.Limiter
	newConnections  *rate.Limiter
	udpFlows        *rate.Limiter
	icmp            *rate.Limiter
	destinationRate keyedRate[netip.Addr]
	sensitiveRate   keyedRate[netpolicy.Endpoint]
	recentEndpoints expiringSet[netpolicy.Endpoint]
	miningFlows     expiringSet[netpolicy.Endpoint]
	connections     expiringSet[connectionKey]
}

func newSandbox(ctx context.Context, router *Router, request SandboxRequest) (*Sandbox, error) {
	ctx, cancel := context.WithCancel(ctx)
	sandbox := &Sandbox{
		router: router, logger: router.logger.With("network", request.Name), context: ctx, cancel: cancel,
		outbound: make(chan []byte, outboundQueue), echoes: make(chan struct{}, concurrentEchoes), queries: make(chan struct{}, netpolicy.ResolverQueries),
		upload: newShaper(), download: newShaper(),
		miningPorts: netpolicy.MiningPorts(), sensitivePorts: netpolicy.SensitivePorts(),
		resolved: make(map[netip.Addr]time.Time), flows: make(map[flowKey]*flow),
		packets: rate.NewLimiter(0, 0), newConnections: rate.NewLimiter(0, 0),
		udpFlows:        rate.NewLimiter(netpolicy.UDPFlowRate, netpolicy.UDPFlowBurst),
		icmp:            rate.NewLimiter(netpolicy.ICMPRate, netpolicy.ICMPBurst),
		destinationRate: newKeyedRate[netip.Addr](netpolicy.DestinationRate, netpolicy.DestinationBurst, netpolicy.DestinationMeterTimeout, netpolicy.MeterCapacity),
		sensitiveRate: newKeyedRate[netpolicy.Endpoint](
			rate.Limit(netpolicy.BruteForceRatePerMinute)/secondsPerMinute, netpolicy.BruteForceBurst, netpolicy.SensitiveMeterTimeout, netpolicy.MeterCapacity,
		),
		recentEndpoints: newExpiringSet[netpolicy.Endpoint](netpolicy.RecentEndpointsTimeout, netpolicy.RecentEndpointsCapacity),
		miningFlows:     newExpiringSet[netpolicy.Endpoint](netpolicy.MiningFlowsTimeout, netpolicy.MiningFlowsCapacity),
		connections:     newExpiringSet[connectionKey](microvm.ConnectionRecordWindow, microvm.ConnectionRecordCapacity),
	}
	tcp, err := newTCPStack(sandbox, request.Sandbox.Gateway)
	if err != nil {
		cancel()
		return nil, err
	}
	sandbox.tcp = tcp
	sandbox.configure(request)
	go tcp.run(ctx)
	go sandbox.write()
	go sandbox.sweep()
	return sandbox, nil
}

func (s *Sandbox) configure(request SandboxRequest) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.policy = request.Sandbox
	limits := s.policy.Limits
	request.Upload.apply(s.upload)
	request.Download.apply(s.download)
	configureRate(s.packets, rate.Limit(limits.PacketsPerSecond), int(limits.PacketsPerSecond))
	configureRate(s.newConnections, rate.Limit(limits.NewConnectionsPerSecond), int(limits.NewConnectionsPerSecond)*netpolicy.NewConnectionBurstFactor)
	if s.policy.Policy.ResetResolved {
		clear(s.resolved)
	}
	for _, address := range s.policy.Policy.WithdrawnResolved {
		delete(s.resolved, address)
	}
	revocation := netpolicy.Revocation{Sandbox: s.policy, Resolved: request.RevokeResolved, Withdrawn: request.WithdrawnRanges}
	for _, current := range s.flows {
		if !s.stillAdmits(revocation, current) {
			s.forget(current)
		}
	}
}

func (s *Sandbox) stillAdmits(revocation netpolicy.Revocation, current *flow) bool {
	remote := current.key.remote
	switch current.kind {
	case flowFromMachine:
		return true
	case flowResolver:
		return revocation.Admits(s.policy.TransitMachine, current.key.protocol, s.policy.ResolverPort)
	case flowService:
		return revocation.Admits(s.policy.TransitMachine, current.key.protocol, remote.Port())
	case flowInternet, flowPeer, flowFromPeer:
	}
	return revocation.Admits(remote.Addr(), current.key.protocol, remote.Port())
}

func (s *Sandbox) allowResolved(entries []netpolicy.ResolvedAddress) {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, entry := range entries {
		s.resolved[entry.Address] = now.Add(entry.Timeout)
	}
}

func (s *Sandbox) forget(current *flow) {
	if s.flows[current.key] == current {
		delete(s.flows, current.key)
	}
	current.release()
}

func (s *Sandbox) sweep() {
	ticker := time.NewTicker(sweepInterval)
	defer ticker.Stop()
	for {
		select {
		case <-s.context.Done():
			return
		case now := <-ticker.C:
			s.expire(now)
		}
	}
}

func (s *Sandbox) expire(now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, current := range s.flows {
		if current.expired(now) {
			s.forget(current)
		}
	}
	maps.DeleteFunc(s.resolved, func(_ netip.Addr, expiry time.Time) bool { return !expiry.After(now) })
	s.destinationRate.expire(now)
	s.sensitiveRate.expire(now)
	s.recentEndpoints.expire(now)
	s.miningFlows.expire(now)
	s.connections.expire(now)
}

func (s *Sandbox) close() error {
	s.cancel()
	s.mu.Lock()
	for _, current := range s.flows {
		s.forget(current)
	}
	link := s.link
	s.link = nil
	s.mu.Unlock()
	s.tcp.close()
	if link == nil {
		return nil
	}
	return closeIgnoringClosed(link)
}

func closeIgnoringClosed(closer io.Closer) error {
	if err := closer.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return err
	}
	return nil
}
