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
	"net/netip"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

type verdict int

const (
	verdictDrop verdict = iota
	verdictReset
	verdictForward
)

func (s *Sandbox) judge(incoming packet, now time.Time) (verdict, *flow) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.policy.Limits.PacketsPerSecond > 0 && !s.packets.AllowN(now, 1) {
		s.guard.PacketsLimited++
		if s.policy.Limits.Enforce {
			return verdictDrop, nil
		}
	}
	if incoming.source.Addr() != s.policy.GuestIP {
		return verdictDrop, nil
	}
	key := flowKey{protocol: incoming.protocol, guestPort: incoming.source.Port(), remote: incoming.destination}
	current := s.flows[key]
	if current != nil && current.closed && (incoming.protocol != netpolicy.ProtocolTCP || incoming.opensTCP()) {
		s.forget(current)
		current = nil
	}
	if slices.Contains(s.policy.Peers, incoming.destination.Addr()) {
		return s.judgePeer(incoming, key, current, now)
	}
	if current != nil {
		return s.judgeEstablished(incoming, current, now), current
	}
	if incoming.protocol == netpolicy.ProtocolTCP && !incoming.opensTCP() {
		if s.policy.Policy.BlockAll {
			return verdictDrop, nil
		}
		return verdictReset, nil
	}
	return s.judgeNew(incoming, key, now)
}

func (s *Sandbox) judgePeer(incoming packet, key flowKey, current *flow, now time.Time) (verdict, *flow) {
	fresh := current == nil && (incoming.protocol != netpolicy.ProtocolTCP || incoming.opensTCP())
	if fresh && s.policy.Limits.Enforce && s.exceedsConnectionLimits(now) {
		return verdictDrop, nil
	}
	if fresh && len(s.flows) < maximumFlows {
		current = newFlow(key, flowPeer)
		s.flows[key] = current
	}
	if current == nil {
		current = newFlow(key, flowPeer)
	}
	current.seenAt = now
	current.observe(incoming.flags, true)
	s.meter.PeerBytes += uint64(len(incoming.bytes))
	return verdictForward, current
}

func (s *Sandbox) judgeEstablished(incoming packet, current *flow, now time.Time) verdict {
	current.seenAt = now
	current.observe(incoming.flags, true)
	if current.kind == flowFromMachine {
		s.meter.MachineEgressBytes += uint64(len(incoming.bytes))
		return verdictForward
	}
	tcp := incoming.protocol == netpolicy.ProtocolTCP
	if tcp && slices.Contains(s.miningPorts, incoming.destination.Port()) {
		s.miningFlows.renew(netpolicy.Endpoint{Address: incoming.destination.Addr(), Port: incoming.destination.Port()}, now)
	}
	s.recordConnection(incoming, now)
	s.meter.InternetEgressBytes += uint64(len(incoming.bytes))
	inspects := tcp && !current.inspected && len(incoming.bytes) > netpolicy.InspectionMinimumBytes &&
		incoming.destination.Port() != netpolicy.HTTPPort && incoming.destination.Port() != netpolicy.HTTPSPort
	if !inspects {
		return verdictForward
	}
	current.inspected = true
	if netpolicy.CarriesStratum(incoming.bytes[:min(len(incoming.bytes), netpolicy.InspectionCaptureBytes)]) {
		s.stratumHits++
		current.closed = true
		current.release()
		return verdictDrop
	}
	return verdictForward
}

func (s *Sandbox) judgeNew(incoming packet, key flowKey, now time.Time) (verdict, *flow) {
	s.track(incoming, now)
	if s.exceedsConnectionLimits(now) && s.policy.Limits.Enforce {
		return verdictDrop, nil
	}
	if s.exceedsDestinationLimits(incoming, now) && s.policy.Limits.Enforce {
		return verdictDrop, nil
	}
	if len(s.flows) >= maximumFlows {
		s.guard.ConnectionCapped++
		return verdictDrop, nil
	}
	kind, decision := s.admit(incoming)
	if decision != verdictForward {
		return decision, nil
	}
	s.meter.InternetEgressBytes += uint64(len(incoming.bytes))
	admitted := newFlow(key, kind)
	admitted.seenAt = now
	s.flows[key] = admitted
	return verdictForward, admitted
}

func (s *Sandbox) track(incoming packet, now time.Time) {
	if incoming.protocol == netpolicy.ProtocolICMP {
		return
	}
	endpoint := netpolicy.Endpoint{Address: incoming.destination.Addr(), Port: incoming.destination.Port()}
	s.recentEndpoints.add(endpoint, now)
	s.recordConnection(incoming, now)
	if incoming.protocol != netpolicy.ProtocolTCP {
		return
	}
	s.guard.TCPAttempts++
	if slices.Contains(s.sensitivePorts, endpoint.Port) && s.sensitiveRate.exceeds(endpoint, now) {
		s.guard.BruteForce++
	}
}

func (s *Sandbox) recordConnection(incoming packet, now time.Time) {
	if incoming.protocol != netpolicy.ProtocolICMP {
		s.connections.renew(connectionKey{protocol: incoming.protocol, remote: incoming.destination}, now)
	}
}

func (s *Sandbox) exceedsConnectionLimits(now time.Time) bool {
	limits := s.policy.Limits
	if limits.MaxConnections > 0 && s.openFlows() >= int(limits.MaxConnections) {
		s.guard.ConnectionCapped++
		if limits.Enforce {
			return true
		}
	}
	if limits.NewConnectionsPerSecond > 0 && !s.newConnections.AllowN(now, 1) {
		s.guard.NewConnectionLimited++
		return limits.Enforce
	}
	return false
}

func (s *Sandbox) exceedsDestinationLimits(incoming packet, now time.Time) bool {
	enforce := s.policy.Limits.Enforce
	if s.destinationRate.exceeds(incoming.destination.Addr(), now) {
		s.guard.DestinationLimited++
		if enforce {
			return true
		}
	}
	if incoming.protocol == netpolicy.ProtocolUDP && !s.udpFlows.AllowN(now, 1) {
		s.guard.UDPLimited++
		return enforce
	}
	if incoming.protocol == netpolicy.ProtocolICMP && !s.icmp.AllowN(now, 1) {
		s.guard.ICMPLimited++
		return enforce
	}
	return false
}

func (s *Sandbox) admit(incoming packet) (flowKind, verdict) {
	address, port := incoming.destination.Addr(), incoming.destination.Port()
	tcp, icmp := incoming.protocol == netpolicy.ProtocolTCP, incoming.protocol == netpolicy.ProtocolICMP
	switch {
	case s.policy.Policy.BlockAll:
		return flowInternet, verdictDrop
	case tcp && address == s.policy.Gateway && slices.Contains(s.policy.ServicePorts, port):
		return flowService, verdictForward
	case !icmp && port == netpolicy.DNSPort && s.policy.ResolverPort != 0:
		if s.openResolverFlows(incoming.protocol) >= resolverCapacity(incoming.protocol) {
			return flowResolver, verdictDrop
		}
		return flowResolver, verdictForward
	case s.policy.Denies(address, incoming.protocol, port):
		return flowInternet, verdictDrop
	}
	if decision, blocked := s.blockedDestination(incoming); blocked {
		return flowInternet, decision
	}
	if contains(s.policy.Policy.Allowed, address) {
		return flowInternet, verdictForward
	}
	if s.policy.Policy.Restricted {
		if s.resolves(address) {
			return flowInternet, verdictForward
		}
		return flowInternet, verdictDrop
	}
	if len(s.policy.Policy.Allowed) == 0 {
		return flowInternet, verdictForward
	}
	return flowInternet, verdictDrop
}

func (s *Sandbox) blockedDestination(incoming packet) (verdict, bool) {
	address, port := incoming.destination.Addr(), incoming.destination.Port()
	tcp := incoming.protocol == netpolicy.ProtocolTCP
	if slices.Contains(s.policy.PoolAddresses, address) {
		s.guard.PoolBlocked++
		return verdictDrop, true
	}
	if incoming.protocol == netpolicy.ProtocolICMP {
		return verdictForward, false
	}
	if tcp && slices.Contains(netpolicy.MailPorts(), port) {
		s.guard.SMTPBlocked++
		return verdictReset, true
	}
	if port == netpolicy.DoTPort || (port == netpolicy.HTTPSPort && slices.Contains(s.policy.Resolvers, address)) {
		s.guard.DoTBlocked++
		return verdictDrop, true
	}
	if tcp && containsPort(netpolicy.BlockedTCPPorts(), port) {
		return verdictDrop, true
	}
	if !tcp && containsPort(netpolicy.BlockedUDPPorts(), port) {
		s.guard.ReflectionBlocked++
		return verdictDrop, true
	}
	return verdictForward, false
}

func (s *Sandbox) resolves(address netip.Addr) bool {
	expiry, known := s.resolved[address]
	return known && expiry.After(time.Now())
}

func (s *Sandbox) openFlows() int {
	open := 0
	for _, current := range s.flows {
		if current.countsAgainstLimit() {
			open++
		}
	}
	return open
}

func (s *Sandbox) openResolverFlows(protocol uint8) int {
	open := 0
	for _, current := range s.flows {
		if current.kind == flowResolver && current.key.protocol == protocol && !current.closed {
			open++
		}
	}
	return open
}

func resolverCapacity(protocol uint8) int {
	if protocol == netpolicy.ProtocolTCP {
		return netpolicy.ResolverTCPConnections
	}
	return resolverUDPSessions
}

func contains(prefixes []netip.Prefix, address netip.Addr) bool {
	return slices.ContainsFunc(prefixes, func(prefix netip.Prefix) bool { return prefix.Contains(address) })
}

func containsPort(ranges []netpolicy.PortRange, port uint16) bool {
	return slices.ContainsFunc(ranges, func(ports netpolicy.PortRange) bool { return ports.Contains(port) })
}
