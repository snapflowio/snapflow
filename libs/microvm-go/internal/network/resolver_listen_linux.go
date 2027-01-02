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
	"net"
	"strconv"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go/internal/network/dnsguard"
	"golang.org/x/net/netutil"
)

func (m *Manager) resolverServers(ctx context.Context) ([]*dns.Server, error) {
	if m.scope.ResolverPort == 0 {
		return []*dns.Server{}, nil
	}
	address := net.JoinHostPort("", strconv.Itoa(int(m.scope.ResolverPort)))
	var listenConfig net.ListenConfig
	packetConn, err := listenConfig.ListenPacket(ctx, dnsguard.UDPNetwork, address)
	if err != nil {
		return nil, fmt.Errorf("listen for sandbox DNS on UDP %s: %w", address, err)
	}
	listener, err := listenConfig.Listen(ctx, dnsguard.TCPNetwork, address)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("listen for sandbox DNS on TCP %s: %w", address, err), packetConn.Close())
	}
	return []*dns.Server{{PacketConn: packetConn}, {Listener: netutil.LimitListener(listener, dnsguard.ResolverGuardQueries)}}, nil
}
