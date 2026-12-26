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
	"fmt"
	"net/netip"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/net"
	"gvisor.dev/gvisor/pkg/buffer"
	"gvisor.dev/gvisor/pkg/tcpip"
	"gvisor.dev/gvisor/pkg/tcpip/adapters/gonet"
	"gvisor.dev/gvisor/pkg/tcpip/header"
	"gvisor.dev/gvisor/pkg/tcpip/link/channel"
	"gvisor.dev/gvisor/pkg/tcpip/network/ipv4"
	"gvisor.dev/gvisor/pkg/tcpip/stack"
	"gvisor.dev/gvisor/pkg/tcpip/transport/tcp"
)

const (
	interfaceID         = tcpip.NICID(1)
	gatewayPrefixBits   = 30
	stackQueue          = 1024
	pendingConnections  = 1024
	minimumSocketBuffer = 4 * 1024
	defaultSocketBuffer = 64 * 1024
	maximumSocketBuffer = 256 * 1024
	tcpNetwork          = "tcp"
)

type tcpStack struct {
	sandbox *Sandbox
	gateway netip.Addr
	stack   *stack.Stack
	link    *channel.Endpoint
}

func newTCPStack(sandbox *Sandbox, gateway netip.Addr) (*tcpStack, error) {
	created := &tcpStack{
		sandbox: sandbox, gateway: gateway,
		stack: stack.New(stack.Options{
			NetworkProtocols:   []stack.NetworkProtocolFactory{ipv4.NewProtocol},
			TransportProtocols: []stack.TransportProtocolFactory{tcp.NewProtocol},
		}),
		link: channel.New(stackQueue, guestnet.MTU, ""),
	}
	if err := created.configure(); err != nil {
		created.close()
		return nil, err
	}
	forwarder := tcp.NewForwarder(created.stack, 0, pendingConnections, created.accept)
	created.stack.SetTransportProtocolHandler(tcp.ProtocolNumber, forwarder.HandlePacket)
	return created, nil
}

func (t *tcpStack) configure() error {
	receive := tcpip.TCPReceiveBufferSizeRangeOption{Min: minimumSocketBuffer, Default: defaultSocketBuffer, Max: maximumSocketBuffer}
	send := tcpip.TCPSendBufferSizeRangeOption{Min: minimumSocketBuffer, Default: defaultSocketBuffer, Max: maximumSocketBuffer}
	selective := tcpip.TCPSACKEnabled(true)
	address := tcpip.ProtocolAddress{Protocol: ipv4.ProtocolNumber, AddressWithPrefix: tcpip.AddressWithPrefix{
		Address: tcpip.AddrFrom4(t.gateway.As4()), PrefixLen: gatewayPrefixBits,
	}}
	for _, step := range []func() tcpip.Error{
		func() tcpip.Error { return t.stack.SetTransportProtocolOption(tcp.ProtocolNumber, &receive) },
		func() tcpip.Error { return t.stack.SetTransportProtocolOption(tcp.ProtocolNumber, &send) },
		func() tcpip.Error { return t.stack.SetTransportProtocolOption(tcp.ProtocolNumber, &selective) },
		func() tcpip.Error { return t.stack.CreateNIC(interfaceID, t.link) },
		func() tcpip.Error {
			return t.stack.AddProtocolAddress(interfaceID, address, stack.AddressProperties{})
		},
		func() tcpip.Error { return t.stack.SetPromiscuousMode(interfaceID, true) },
		func() tcpip.Error { return t.stack.SetSpoofing(interfaceID, true) },
	} {
		if failure := step(); failure != nil {
			return fmt.Errorf("configure the sandbox TCP stack: %s", failure)
		}
	}
	t.stack.SetRouteTable([]tcpip.Route{{Destination: header.IPv4EmptySubnet, NIC: interfaceID}})
	return nil
}

func (t *tcpStack) close() {
	t.link.Close()
	t.stack.Destroy()
}

func (t *tcpStack) inject(raw []byte) {
	incoming := stack.NewPacketBuffer(stack.PacketBufferOptions{Payload: buffer.MakeWithData(raw)})
	defer incoming.DecRef()
	t.link.InjectInbound(ipv4.ProtocolNumber, incoming)
}

func (t *tcpStack) run(ctx context.Context) {
	for {
		outgoing := t.link.ReadContext(ctx)
		if outgoing == nil {
			return
		}
		view := outgoing.ToView()
		datagram := append([]byte(nil), view.AsSlice()...)
		view.Release()
		outgoing.DecRef()
		t.sandbox.observeReply(datagram, time.Now())
		select {
		case t.sandbox.outbound <- datagram:
		case <-ctx.Done():
			return
		}
	}
}

func (t *tcpStack) dialGuest(ctx context.Context, request dialRequest, guest netip.Addr) (guestConnection, error) {
	if request.Network != tcpNetwork {
		return guestConnection{}, fmt.Errorf("only TCP connections to a sandbox are supported, not %q", request.Network)
	}
	remote := tcpip.FullAddress{NIC: interfaceID, Addr: tcpip.AddrFrom4(guest.As4()), Port: request.Port}
	local := tcpip.FullAddress{NIC: interfaceID, Addr: tcpip.AddrFrom4(t.gateway.As4())}
	connection, err := gonet.DialTCPWithBind(ctx, t.stack, local, remote, ipv4.ProtocolNumber)
	if err != nil {
		return guestConnection{}, err
	}
	return guestConnection{TCPConn: connection, abort: connection.Close}, nil
}

func (s *Sandbox) observeReply(raw []byte, now time.Time) {
	reply, parsed := parsePacket(raw)
	if !parsed {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	key := flowKey{protocol: reply.protocol, guestPort: reply.destination.Port(), remote: reply.source}
	current := s.flows[key]
	if reply.opensTCP() && (current == nil || current.closed) {
		if current != nil {
			s.forget(current)
		}
		current = newFlow(key, flowFromMachine)
		s.flows[key] = current
	}
	if current == nil {
		return
	}
	current.seenAt, current.answered = now, true
	current.observe(reply.flags, false)
	if current.kind == flowFromMachine {
		s.meter.MachineIngressBytes += uint64(len(raw))
		return
	}
	s.meter.InternetIngressBytes += uint64(len(raw))
	if reply.flags.Contains(header.TCPFlagRst) {
		s.guard.TCPRefused++
	}
}
