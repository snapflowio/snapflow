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
	"net/netip"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"golang.org/x/sys/unix"
	"gvisor.dev/gvisor/pkg/abi/linux"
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
)

func ApplyPod(pod nftrules.Pod) error {
	if err := replaceTable(filterTable, []chain{
		{hook: linux.NF_INET_LOCAL_IN, rules: podInputRules(pod)},
		{hook: linux.NF_INET_FORWARD, rules: podForwardRules(pod)},
		{hook: linux.NF_INET_LOCAL_OUT},
	}); err != nil {
		return err
	}
	return replaceTable(natTable, []chain{
		{hook: linux.NF_INET_PRE_ROUTING, rules: podPortTranslation(pod)},
		{hook: linux.NF_INET_LOCAL_IN},
		{hook: linux.NF_INET_LOCAL_OUT},
		{hook: linux.NF_INET_POST_ROUTING, rules: podSourceTranslation(pod)},
	})
}

func podInputRules(pod nftrules.Pod) []rule {
	var fromPod linux.IPTIP
	fromPod.InputInterface, fromPod.InputInterfaceMask = interfaceName(pod.Bridge)
	toResolver := fromPod
	toResolver.Dst, toResolver.DstMask = hostMatch(pod.Gateway)
	return []rule{
		portRule(toResolver, unix.IPPROTO_TCP, netpolicy.DNSPort, verdict(verdictAccept)),
		portRule(toResolver, unix.IPPROTO_UDP, netpolicy.DNSPort, verdict(verdictAccept)),
		{packet: fromPod, matches: []extension{stateMatch(linux.XT_CONNTRACK_STATE_ESTABLISHED|linux.XT_CONNTRACK_STATE_RELATED, false)}, target: verdict(verdictAccept)},
		{packet: fromPod, target: verdict(verdictDrop)},
	}
}

func podForwardRules(pod nftrules.Pod) []rule {
	var inbound linux.IPTIP
	inbound.InputInterface, inbound.InputInterfaceMask = interfaceName(pod.Uplink)
	inbound.OutputInterface, inbound.OutputInterfaceMask = interfaceName(pod.Bridge)
	return []rule{{
		packet:  inbound,
		matches: []extension{stateMatch(linux.XT_CONNTRACK_STATE_NEW, false), stateMatch(linux.XT_CONNTRACK_STATE_DNAT, true)},
		target:  verdict(verdictDrop),
	}}
}

func podPortTranslation(pod nftrules.Pod) []rule {
	var toGuest linux.IPTIP
	toGuest.Dst, toGuest.DstMask = hostMatch(pod.GuestIP)
	rules := make([]rule, 0, len(pod.Ports))
	for _, port := range pod.Ports {
		networkPort := binary.NativeEndian.Uint16(binary.BigEndian.AppendUint16(nil, port.Target.Port()))
		target := translation(linux.NfNATIPV4Range{
			Flags: linux.NF_NAT_RANGE_MAP_IPS | linux.NF_NAT_RANGE_PROTO_SPECIFIED,
			MinIP: port.Target.Addr().As4(), MaxIP: port.Target.Addr().As4(),
			MinPort: networkPort, MaxPort: networkPort,
		})
		rules = append(rules, portRule(toGuest, port.Protocol, port.GuestPort, extension{name: destinationTargetName, body: target}))
	}
	return rules
}

func podSourceTranslation(pod nftrules.Pod) []rule {
	masquerade := extension{name: masqueradeTargetName, body: translation(linux.NfNATIPV4Range{})}
	var outbound linux.IPTIP
	outbound.Src, outbound.SrcMask = prefixMatch(pod.Subnet)
	returning := outbound
	outbound.OutputInterface, outbound.OutputInterfaceMask = interfaceName(pod.Uplink)
	returning.OutputInterface, returning.OutputInterfaceMask = interfaceName(pod.Bridge)
	return []rule{
		{packet: outbound, target: masquerade},
		{packet: returning, matches: []extension{stateMatch(linux.XT_CONNTRACK_STATE_DNAT, false)}, target: masquerade},
	}
}

func portRule(packet linux.IPTIP, protocol byte, port uint16, target extension) rule {
	packet.Protocol = uint16(protocol)
	match := extension{name: udpMatchName, body: marshal(&linux.XTUDP{
		SourcePortEnd: math.MaxUint16, DestinationPortStart: port, DestinationPortEnd: port,
	})}
	if protocol == unix.IPPROTO_TCP {
		match = extension{name: tcpMatchName, body: marshal(&linux.XTTCP{
			SourcePortEnd: math.MaxUint16, DestinationPortStart: port, DestinationPortEnd: port,
		})}
	}
	return rule{packet: packet, matches: []extension{match}, target: target}
}

func stateMatch(states uint16, inverse bool) extension {
	match := linux.XTConntrackMtinfo3{MatchFlags: linux.XT_CONNTRACK_STATE, StateMask: states}
	if inverse {
		match.InvertFlags = linux.XT_CONNTRACK_STATE
	}
	return extension{name: connectionMatchName, revision: connectionRevision, body: marshal(&match)}
}

func translation(addresses linux.NfNATIPV4Range) []byte {
	return marshal(&linux.NfNATIPV4MultiRangeCompat{RangeSize: 1, RangeIPV4: addresses})
}

func hostMatch(address netip.Addr) (encoded, mask linux.InetAddr) {
	return prefixMatch(netip.PrefixFrom(address, address.BitLen()))
}
