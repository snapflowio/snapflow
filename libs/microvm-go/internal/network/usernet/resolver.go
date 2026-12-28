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
	"fmt"
	"io"
	"net"
	"net/netip"
	"sync"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

const (
	unixNetwork               = "unix"
	introductionAddressOffset = 1
	introductionBytes         = 5
)

var errResolverTransport = errors.New("a sandbox DNS connection names an unknown transport")

func (s *Sandbox) dialResolver(ctx context.Context, network string) (halfCloser, error) {
	dialed, err := (&net.Dialer{}).DialContext(ctx, unixNetwork, s.router.resolver)
	if err != nil {
		return nil, fmt.Errorf("dial the sandbox DNS guard: %w", err)
	}
	connection, err := requireHalfCloser(dialed)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	transit := s.policy.TransitIP.As4()
	s.mu.Unlock()
	transport := netpolicy.ProtocolUDP
	if network == tcpNetwork {
		transport = netpolicy.ProtocolTCP
	}
	if _, err := connection.Write(append([]byte{transport}, transit[:]...)); err != nil {
		return nil, errors.Join(fmt.Errorf("introduce a sandbox to the DNS guard: %w", err), connection.Close())
	}
	return connection, nil
}

type ResolverListener struct {
	net.Listener
}

type resolverConnection struct {
	net.Conn
	once    sync.Once
	failure error
	source  net.Addr
}

func (listener ResolverListener) Accept() (net.Conn, error) {
	connection, err := listener.Listener.Accept()
	if err != nil {
		return nil, err
	}
	return &resolverConnection{Conn: connection, source: connection.RemoteAddr()}, nil
}

func (connection *resolverConnection) Read(target []byte) (int, error) {
	connection.once.Do(func() { connection.failure = connection.identify() })
	if connection.failure != nil {
		return 0, connection.failure
	}
	return connection.Conn.Read(target)
}

func (connection *resolverConnection) RemoteAddr() net.Addr {
	return connection.source
}

func (connection *resolverConnection) identify() error {
	var introduction [introductionBytes]byte
	if _, err := io.ReadFull(connection.Conn, introduction[:]); err != nil {
		return err
	}
	source := netip.AddrPortFrom(netip.AddrFrom4([4]byte(introduction[introductionAddressOffset:])), 0)
	switch introduction[0] {
	case netpolicy.ProtocolTCP:
		connection.source = net.TCPAddrFromAddrPort(source)
	case netpolicy.ProtocolUDP:
		connection.source = net.UDPAddrFromAddrPort(source)
	default:
		return errResolverTransport
	}
	return nil
}
