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

package iptrules

import (
	"encoding/binary"
	"math"
	"net"
	"net/netip"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"golang.org/x/sys/unix"
)

const (
	filterTable           = "filter"
	natTable              = "nat"
	tcpMatchName          = "tcp"
	udpMatchName          = "udp"
	connectionMatchName   = "conntrack"
	connectionRevision    = 3
	destinationTargetName = "DNAT"
	masqueradeTargetName  = "MASQUERADE"
	natMapsAddress        = 1 << 0
	natMapsPort           = 1 << 1
	natRangeCount         = 1
	matchesState          = 1 << 0
	stateEstablished      = 1 << 1
	stateRelated          = 1 << 2
	stateNew              = 1 << 3
	stateTranslated       = 1 << 7
	connectionAddresses   = 8
	connectionPorts       = 4
)

type tcpMatch struct {
	SourceFirst      uint16
	SourceLast       uint16
	DestinationFirst uint16
	DestinationLast  uint16
	Option           uint8
	FlagMask         uint8
	FlagCompare      uint8
	Inverse          uint8
}

type udpMatch struct {
	SourceFirst      uint16
	SourceLast       uint16
	DestinationFirst uint16
	DestinationLast  uint16
	Inverse          uint8
	Padding          uint8
}

type connectionMatch struct {
	Addresses     [connectionAddresses][net.IPv6len]byte
	ExpiresAfter  uint32
	ExpiresBefore uint32
	Protocol      uint16
	FirstPorts    [connectionPorts]uint16
	Matches       uint16
	Inverse       uint16
	States        uint16
	Statuses      uint16
	LastPorts     [connectionPorts]uint16
	Padding       uint16
}

type natRange struct {
	Count     uint32
	Flags     uint32
	First     [net.IPv4len]byte
	Last      [net.IPv4len]byte
	FirstPort [2]byte
	LastPort  [2]byte
}

func ApplyPod(pod nftrules.Pod) error {
	if err := replaceTable(filterTable, []chain{
		{hook: hookInput, rules: podInputRules(pod)},
		{hook: hookForward, rules: podForwardRules(pod)},
		{hook: hookOutput},
	}); err != nil {
		return err
	}
	return replaceTable(natTable, []chain{
		{hook: hookPrerouting, rules: podPortTranslation(pod)},
		{hook: hookInput},
		{hook: hookOutput},
		{hook: hookPostrouting, rules: podSourceTranslation(pod)},
	})
}

func podInputRules(pod nftrules.Pod) []rule {
	var fromPod packetMatch
	fromPod.Input, fromPod.InputMask = interfaceName(pod.Bridge)
	toResolver := fromPod
	toResolver.Destination, toResolver.DestinationMask = hostMatch(pod.Gateway)
	return []rule{
		portRule(toResolver, unix.IPPROTO_TCP, netpolicy.DNSPort, verdict(verdictAccept)),
		portRule(toResolver, unix.IPPROTO_UDP, netpolicy.DNSPort, verdict(verdictAccept)),
		{packet: fromPod, matches: []extension{stateMatch(stateEstablished|stateRelated, false)}, target: verdict(verdictAccept)},
		{packet: fromPod, target: verdict(verdictDrop)},
	}
}

func podForwardRules(pod nftrules.Pod) []rule {
	var inbound packetMatch
	inbound.Input, inbound.InputMask = interfaceName(pod.Uplink)
	inbound.Output, inbound.OutputMask = interfaceName(pod.Bridge)
	return []rule{{
		packet:  inbound,
		matches: []extension{stateMatch(stateNew, false), stateMatch(stateTranslated, true)},
		target:  verdict(verdictDrop),
	}}
}

func podPortTranslation(pod nftrules.Pod) []rule {
	var toGuest packetMatch
	toGuest.Destination, toGuest.DestinationMask = hostMatch(pod.GuestIP)
	rules := make([]rule, 0, len(pod.Ports))
	for _, port := range pod.Ports {
		target := natRange{
			Count: natRangeCount, Flags: natMapsAddress | natMapsPort,
			First: port.Target.Addr().As4(), Last: port.Target.Addr().As4(),
		}
		binary.BigEndian.PutUint16(target.FirstPort[:], port.Target.Port())
		target.LastPort = target.FirstPort
		rules = append(rules, portRule(toGuest, port.Protocol, port.GuestPort, extension{name: destinationTargetName, body: target}))
	}
	return rules
}

func podSourceTranslation(pod nftrules.Pod) []rule {
	masquerade := extension{name: masqueradeTargetName, body: natRange{Count: natRangeCount}}
	var outbound packetMatch
	outbound.Source, outbound.SourceMask = prefixMatch(pod.Subnet)
	returning := outbound
	outbound.Output, outbound.OutputMask = interfaceName(pod.Uplink)
	returning.Output, returning.OutputMask = interfaceName(pod.Bridge)
	return []rule{
		{packet: outbound, target: masquerade},
		{packet: returning, matches: []extension{stateMatch(stateTranslated, false)}, target: masquerade},
	}
}

func portRule(packet packetMatch, protocol byte, port uint16, target extension) rule {
	packet.Protocol = uint16(protocol)
	match := extension{name: udpMatchName, body: udpMatch{
		SourceLast: math.MaxUint16, DestinationFirst: port, DestinationLast: port,
	}}
	if protocol == unix.IPPROTO_TCP {
		match = extension{name: tcpMatchName, body: tcpMatch{
			SourceLast: math.MaxUint16, DestinationFirst: port, DestinationLast: port,
		}}
	}
	return rule{packet: packet, matches: []extension{match}, target: target}
}

func stateMatch(states uint16, inverse bool) extension {
	match := connectionMatch{Matches: matchesState, States: states}
	if inverse {
		match.Inverse = matchesState
	}
	return extension{name: connectionMatchName, revision: connectionRevision, body: match}
}

func hostMatch(address netip.Addr) (encoded, mask [net.IPv4len]byte) {
	return prefixMatch(netip.PrefixFrom(address, address.BitLen()))
}
