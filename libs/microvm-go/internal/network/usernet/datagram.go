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
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"net"
	"net/netip"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"gvisor.dev/gvisor/pkg/tcpip/header"
)

const (
	ipv4UDPNetwork    = "udp4"
	frameLengthBytes  = 2
	echoAnswerTimeout = 4 * time.Second
)

type EchoFunc func(ctx context.Context, destination netip.Addr, payload []byte, timeout time.Duration) ([]byte, error)

func (s *Sandbox) forwardDatagram(incoming packet, current *flow) {
	if current.kind == flowResolver {
		s.forwardQuery(incoming, current)
		return
	}
	if err := s.openDatagrams(current); err != nil {
		s.logger.Debug("could not open a datagram flow", "destination", current.key.remote.String(), "error", err)
		return
	}
	if _, err := current.datagrams.Write(incoming.udpPayload()); err != nil {
		s.logger.Debug("could not send a datagram", "destination", current.key.remote.String(), "error", err)
	}
}

func (s *Sandbox) forwardQuery(incoming packet, current *flow) {
	select {
	case s.queries <- struct{}{}:
	default:
		return
	}
	query := slices.Clone(incoming.udpPayload())
	guest := netip.AddrPortFrom(s.guestAddress(), current.key.guestPort)
	go func() {
		defer func() { <-s.queries }()
		answer, err := s.resolve(current.context, query)
		if err != nil {
			s.logger.Debug("a DNS query was not answered", "error", err)
			return
		}
		s.reply(current, udpDatagram(current.key.remote, guest, answer))
	}()
}

func (s *Sandbox) resolve(ctx context.Context, query []byte) (_ []byte, returnErr error) {
	dialCtx, cancel := context.WithTimeout(ctx, remoteDialTimeout)
	defer cancel()
	connection, err := s.dialResolver(dialCtx, ipv4UDPNetwork)
	if err != nil {
		return nil, err
	}
	defer func() { returnErr = errors.Join(returnErr, closeIgnoringClosed(connection)) }()
	stopClosing := context.AfterFunc(ctx, func() {
		if err := closeIgnoringClosed(connection); err != nil {
			s.logger.Debug("could not close a DNS exchange", "error", err)
		}
	})
	defer stopClosing()
	framed := binary.BigEndian.AppendUint16(make([]byte, 0, frameLengthBytes+len(query)), uint16(len(query)))
	if _, err := connection.Write(append(framed, query...)); err != nil {
		return nil, fmt.Errorf("send a query to the sandbox DNS guard: %w", err)
	}
	var length [frameLengthBytes]byte
	if _, err := io.ReadFull(connection, length[:]); err != nil {
		return nil, fmt.Errorf("read an answer of the sandbox DNS guard: %w", err)
	}
	answer := make([]byte, binary.BigEndian.Uint16(length[:]))
	if len(answer) > netpolicy.MaximumDatagramPayload {
		return nil, fmt.Errorf("a DNS answer of %d bytes does not fit a datagram", len(answer))
	}
	if _, err := io.ReadFull(connection, answer); err != nil {
		return nil, fmt.Errorf("read an answer of the sandbox DNS guard: %w", err)
	}
	return answer, nil
}

func (s *Sandbox) openDatagrams(current *flow) error {
	if current.datagrams != nil {
		return nil
	}
	connection, err := s.dialDatagrams(current)
	if err != nil {
		s.endServing(current)
		return err
	}
	current.datagrams = connection
	context.AfterFunc(current.context, func() {
		if err := closeIgnoringClosed(connection); err != nil {
			s.logger.Debug("could not close a datagram flow", "error", err)
		}
	})
	go s.receiveDatagrams(current, connection)
	return nil
}

func (s *Sandbox) dialDatagrams(current *flow) (net.Conn, error) {
	ctx, cancel := context.WithTimeout(current.context, remoteDialTimeout)
	defer cancel()
	return (&net.Dialer{}).DialContext(ctx, ipv4UDPNetwork, current.key.remote.String())
}

func (s *Sandbox) receiveDatagrams(current *flow, connection net.Conn) {
	defer current.release()
	payload := make([]byte, netpolicy.MaximumDatagramPayload)
	guest := netip.AddrPortFrom(s.guestAddress(), current.key.guestPort)
	for {
		size, err := connection.Read(payload)
		if err != nil {
			s.endServing(current)
			if !errors.Is(err, net.ErrClosed) && !errors.Is(err, io.EOF) {
				s.logger.Debug("a datagram flow ended with an error", "destination", current.key.remote.String(), "error", err)
			}
			return
		}
		s.reply(current, udpDatagram(current.key.remote, guest, payload[:size]))
	}
}

func (s *Sandbox) reply(current *flow, datagram []byte) {
	s.mu.Lock()
	current.seenAt, current.answered = time.Now(), true
	s.meter.InternetIngressBytes += uint64(len(datagram))
	s.mu.Unlock()
	s.offer(datagram)
}

func (s *Sandbox) guestAddress() netip.Addr {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.policy.GuestIP
}

func (s *Sandbox) forwardEcho(incoming packet, current *flow) {
	if s.router.echo == nil || header.ICMPv4(incoming.transport).Type() != header.ICMPv4Echo {
		return
	}
	select {
	case s.echoes <- struct{}{}:
	default:
		return
	}
	incoming.transport = append([]byte(nil), incoming.transport...)
	go func() {
		defer func() { <-s.echoes }()
		answer, err := s.router.echo(current.context, incoming.destination.Addr(), header.ICMPv4(incoming.transport).Payload(), echoAnswerTimeout)
		if err != nil {
			s.logger.Debug("an echo request was not answered", "destination", incoming.destination.Addr().String(), "error", err)
			return
		}
		s.reply(current, echoReply(incoming, answer))
	}()
}
