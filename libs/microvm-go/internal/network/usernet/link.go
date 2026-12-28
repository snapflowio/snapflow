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
	"errors"
	"io"
	"net"
	"net/netip"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/net"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

func (s *Sandbox) attach(link net.Conn) error {
	s.mu.Lock()
	if s.context.Err() != nil {
		s.mu.Unlock()
		return ErrSandboxUnknown
	}
	previous := s.link
	s.link = link
	s.mu.Unlock()
	if previous == nil {
		return nil
	}
	return closeIgnoringClosed(previous)
}

func (s *Sandbox) detach(link net.Conn) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.link == link {
		s.link = nil
	}
}

func (s *Sandbox) serve(link net.Conn, reader io.Reader) error {
	s.serving.Lock()
	defer s.serving.Unlock()
	defer s.detach(link)
	buffer := guestnet.NewBuffer()
	for {
		raw, err := guestnet.ReadPacket(reader, buffer)
		if errors.Is(err, io.EOF) || errors.Is(err, net.ErrClosed) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := s.receive(raw); err != nil {
			return err
		}
	}
}

func (s *Sandbox) receive(raw []byte) error {
	if err := s.upload.WaitN(s.context, len(raw)); err != nil {
		return err
	}
	s.mu.Lock()
	s.meter.LinkEgressBytes += uint64(len(raw))
	s.mu.Unlock()
	incoming, parsed := parsePacket(raw)
	if !parsed {
		return nil
	}
	decision, current := s.judge(incoming, time.Now())
	switch decision {
	case verdictReset:
		s.offer(resetReply(incoming))
		return nil
	case verdictDrop:
		return nil
	case verdictForward:
	}
	if current.kind != flowFromMachine {
		if err := s.router.upload.WaitN(s.context, len(incoming.bytes)); err != nil {
			return err
		}
	}
	s.forward(incoming, current)
	return nil
}

func (s *Sandbox) forward(incoming packet, current *flow) {
	switch {
	case current.kind == flowPeer || current.kind == flowFromPeer:
		s.forwardToPeer(incoming)
	case incoming.protocol == netpolicy.ProtocolTCP:
		s.tcp.inject(incoming.bytes)
	case incoming.protocol == netpolicy.ProtocolUDP:
		s.forwardDatagram(incoming, current)
	case incoming.protocol == netpolicy.ProtocolICMP:
		s.forwardEcho(incoming, current)
	}
}

func (s *Sandbox) forwardToPeer(incoming packet) {
	s.mu.Lock()
	transit := s.policy.TransitIP
	s.mu.Unlock()
	if peer, known := s.router.byTransitAddress(incoming.destination.Addr()); known {
		peer.acceptFromPeer(incoming, transit, time.Now())
	}
}

func (s *Sandbox) acceptFromPeer(incoming packet, source netip.Addr, now time.Time) {
	key := flowKey{
		protocol: incoming.protocol, guestPort: incoming.destination.Port(),
		remote: netip.AddrPortFrom(source, incoming.source.Port()),
	}
	if incoming.protocol == netpolicy.ProtocolICMP {
		key.guestPort, key.remote = incoming.source.Port(), netip.AddrPortFrom(source, 0)
	}
	s.mu.Lock()
	if !slices.Contains(s.policy.Peers, source) {
		s.mu.Unlock()
		return
	}
	current := s.flows[key]
	if current == nil && len(s.flows) < maximumFlows {
		current = newFlow(key, flowFromPeer)
		s.flows[key] = current
	}
	if current != nil {
		current.seenAt, current.answered = now, true
		current.observe(incoming.flags, false)
	}
	s.meter.PeerBytes += uint64(len(incoming.bytes))
	guest := s.policy.GuestIP
	s.mu.Unlock()
	s.offer(incoming.readdress(source, guest))
}

func (s *Sandbox) offer(datagram []byte) {
	select {
	case s.outbound <- datagram:
	default:
	}
}

func (s *Sandbox) write() {
	buffer := guestnet.NewBuffer()
	for {
		select {
		case <-s.context.Done():
			return
		case datagram := <-s.outbound:
			if err := s.deliver(datagram, buffer); err != nil {
				s.logger.Debug("could not deliver a packet to the sandbox", "error", err)
			}
		}
	}
}

func (s *Sandbox) deliver(datagram, buffer []byte) error {
	if err := s.download.WaitN(s.context, len(datagram)); err != nil {
		return err
	}
	s.mu.Lock()
	link := s.link
	s.mu.Unlock()
	if link == nil {
		return nil
	}
	if err := guestnet.WritePacket(link, buffer, copy(guestnet.Payload(buffer), datagram)); err != nil {
		return errors.Join(err, closeIgnoringClosed(link))
	}
	s.mu.Lock()
	s.meter.LinkIngressBytes += uint64(len(datagram))
	s.mu.Unlock()
	return nil
}
