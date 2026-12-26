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

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"gvisor.dev/gvisor/pkg/tcpip"
	"gvisor.dev/gvisor/pkg/tcpip/checksum"
	"gvisor.dev/gvisor/pkg/tcpip/header"
)

const packetTTL = 64

type packet struct {
	bytes       []byte
	transport   []byte
	protocol    uint8
	source      netip.AddrPort
	destination netip.AddrPort
	flags       header.TCPFlags
}

func parsePacket(raw []byte) (packet, bool) {
	ip := header.IPv4(raw)
	if !ip.IsValid(len(raw)) || ip.More() || ip.FragmentOffset() != 0 {
		return packet{}, false
	}
	raw = raw[:ip.TotalLength()]
	parsed := packet{bytes: raw, transport: raw[ip.HeaderLength():], protocol: ip.Protocol()}
	var sourcePort, destinationPort uint16
	switch parsed.protocol {
	case netpolicy.ProtocolTCP:
		tcp := header.TCP(parsed.transport)
		if len(tcp) < header.TCPMinimumSize || int(tcp.DataOffset()) < header.TCPMinimumSize || int(tcp.DataOffset()) > len(tcp) {
			return packet{}, false
		}
		sourcePort, destinationPort, parsed.flags = tcp.SourcePort(), tcp.DestinationPort(), tcp.Flags()
	case netpolicy.ProtocolUDP:
		udp := header.UDP(parsed.transport)
		if len(udp) < header.UDPMinimumSize || int(udp.Length()) < header.UDPMinimumSize || int(udp.Length()) > len(udp) {
			return packet{}, false
		}
		parsed.transport = parsed.transport[:udp.Length()]
		sourcePort, destinationPort = udp.SourcePort(), udp.DestinationPort()
	case netpolicy.ProtocolICMP:
		icmp := header.ICMPv4(parsed.transport)
		if len(icmp) < header.ICMPv4MinimumSize {
			return packet{}, false
		}
		sourcePort = icmp.Ident()
	default:
		return packet{}, false
	}
	parsed.source = netip.AddrPortFrom(netip.AddrFrom4(ip.SourceAddress().As4()), sourcePort)
	parsed.destination = netip.AddrPortFrom(netip.AddrFrom4(ip.DestinationAddress().As4()), destinationPort)
	return parsed, true
}

func (p packet) opensTCP() bool {
	return p.flags.Contains(header.TCPFlagSyn) && !p.flags.Contains(header.TCPFlagAck)
}

func (p packet) udpPayload() []byte {
	return p.transport[header.UDPMinimumSize:]
}

func (p packet) readdress(source, destination netip.Addr) []byte {
	translated := append([]byte(nil), p.bytes...)
	ip := header.IPv4(translated)
	oldSource, oldDestination := ip.SourceAddress(), ip.DestinationAddress()
	newSource, newDestination := tcpip.AddrFrom4(source.As4()), tcpip.AddrFrom4(destination.As4())
	ip.SetSourceAddressWithChecksumUpdate(newSource)
	ip.SetDestinationAddressWithChecksumUpdate(newDestination)
	transport := translated[ip.HeaderLength():]
	switch p.protocol {
	case netpolicy.ProtocolTCP:
		header.TCP(transport).UpdateChecksumPseudoHeaderAddress(oldSource, newSource, true)
		header.TCP(transport).UpdateChecksumPseudoHeaderAddress(oldDestination, newDestination, true)
	case netpolicy.ProtocolUDP:
		if header.UDP(transport).Checksum() != 0 {
			header.UDP(transport).UpdateChecksumPseudoHeaderAddress(oldSource, newSource, true)
			header.UDP(transport).UpdateChecksumPseudoHeaderAddress(oldDestination, newDestination, true)
		}
	}
	return translated
}

func newIPv4(protocol uint8, source, destination netip.Addr, transportBytes int) (datagram, transport []byte) {
	datagram = make([]byte, header.IPv4MinimumSize+transportBytes)
	ip := header.IPv4(datagram)
	ip.Encode(&header.IPv4Fields{
		TotalLength: uint16(len(datagram)), TTL: packetTTL, Protocol: protocol,
		SrcAddr: tcpip.AddrFrom4(source.As4()), DstAddr: tcpip.AddrFrom4(destination.As4()),
	})
	ip.SetChecksum(^ip.CalculateChecksum())
	return datagram, datagram[header.IPv4MinimumSize:]
}

func udpDatagram(source, destination netip.AddrPort, payload []byte) []byte {
	length := header.UDPMinimumSize + len(payload)
	datagram, transport := newIPv4(netpolicy.ProtocolUDP, source.Addr(), destination.Addr(), length)
	udp := header.UDP(transport)
	udp.Encode(&header.UDPFields{SrcPort: source.Port(), DstPort: destination.Port(), Length: uint16(length)})
	copy(udp.Payload(), payload)
	udp.SetChecksum(^checksum.Checksum(transport, pseudoHeader(header.UDPProtocolNumber, source, destination, length)))
	return datagram
}

func echoReply(request packet, reply []byte) []byte {
	asked := header.ICMPv4(request.transport)
	datagram, transport := newIPv4(netpolicy.ProtocolICMP, request.destination.Addr(), request.source.Addr(), header.ICMPv4MinimumSize+len(reply))
	icmp := header.ICMPv4(transport)
	icmp.SetType(header.ICMPv4EchoReply)
	icmp.SetIdent(asked.Ident())
	icmp.SetSequence(asked.Sequence())
	copy(icmp.Payload(), reply)
	icmp.SetChecksum(^checksum.Checksum(transport, 0))
	return datagram
}

func resetReply(request packet) []byte {
	asked := header.TCP(request.transport)
	fields := header.TCPFields{
		SrcPort: request.destination.Port(), DstPort: request.source.Port(),
		DataOffset: header.TCPMinimumSize, Flags: header.TCPFlagRst,
	}
	if request.flags.Contains(header.TCPFlagAck) {
		fields.SeqNum = asked.AckNumber()
	} else {
		fields.Flags |= header.TCPFlagAck
		fields.AckNum = asked.SequenceNumber() + uint32(len(asked.Payload()))
		if request.flags.Contains(header.TCPFlagSyn) {
			fields.AckNum++
		}
	}
	datagram, transport := newIPv4(netpolicy.ProtocolTCP, request.destination.Addr(), request.source.Addr(), header.TCPMinimumSize)
	tcp := header.TCP(transport)
	tcp.Encode(&fields)
	tcp.SetChecksum(^checksum.Checksum(transport, pseudoHeader(header.TCPProtocolNumber, request.destination, request.source, header.TCPMinimumSize)))
	return datagram
}

func pseudoHeader(protocol tcpip.TransportProtocolNumber, source, destination netip.AddrPort, length int) uint16 {
	return header.PseudoHeaderChecksum(protocol, tcpip.AddrFrom4(source.Addr().As4()), tcpip.AddrFrom4(destination.Addr().As4()), uint16(length))
}
