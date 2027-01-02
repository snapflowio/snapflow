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
	"time"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	resolverPort           = 53
	resolverRecordTTL      = 5 * time.Second
	resolverForwardTimeout = 6 * time.Second
	resolverUDP            = "udp"
	resolverTCP            = "tcp"
)

const (
	embeddedResolverAddress = "127.0.0.11"
	serversPerSocketPair    = 2
)

type podResolver struct {
	names    podNames
	upstream string
	clients  map[string]*dns.Client
	errors   chan error
}

type resolverSockets struct {
	packets net.PacketConn
	stream  net.Listener
}

func listenResolver(ctx context.Context, address string) (resolverSockets, error) {
	endpoint := net.JoinHostPort(address, strconv.Itoa(resolverPort))
	listen := net.ListenConfig{}
	packets, err := listen.ListenPacket(ctx, resolverUDP, endpoint)
	if err != nil {
		return resolverSockets{}, fmt.Errorf("listen for DNS datagrams on %s: %w", endpoint, err)
	}
	stream, err := listen.Listen(ctx, resolverTCP, endpoint)
	if err != nil {
		return resolverSockets{}, errors.Join(fmt.Errorf("listen for DNS connections on %s: %w", endpoint, err), packets.Close())
	}
	return resolverSockets{packets: packets, stream: stream}, nil
}

func (sockets resolverSockets) Close() error {
	return errors.Join(sockets.packets.Close(), sockets.stream.Close())
}

func closeResolverSockets(all []resolverSockets) error {
	failures := make([]error, 0, len(all))
	for _, sockets := range all {
		failures = append(failures, sockets.Close())
	}
	return errors.Join(failures...)
}

func startPodResolver(upstream net.IP, names podNames, all []resolverSockets) *podResolver {
	servers := make([]*dns.Server, 0, serversPerSocketPair*len(all))
	for _, sockets := range all {
		servers = append(servers, &dns.Server{PacketConn: sockets.packets}, &dns.Server{Listener: sockets.stream})
	}
	resolver := &podResolver{
		names:    names,
		upstream: net.JoinHostPort(upstream.String(), strconv.Itoa(resolverPort)),
		clients: map[string]*dns.Client{
			resolverUDP: {Net: resolverUDP, Timeout: resolverForwardTimeout},
			resolverTCP: {Net: resolverTCP, Timeout: resolverForwardTimeout},
		},
		errors: make(chan error, len(servers)),
	}
	for _, server := range servers {
		server.Handler = resolver
		go func() { resolver.errors <- fmt.Errorf("the pod DNS server stopped: %w", server.ActivateAndServe()) }()
	}
	return resolver
}

func (resolver *podResolver) Errors() <-chan error {
	return resolver.errors
}

func (resolver *podResolver) ServeDNS(writer dns.ResponseWriter, request *dns.Msg) {
	response, known := resolver.names.answer(request)
	if !known {
		response = resolver.forward(writer.RemoteAddr().Network(), request)
	}
	if err := writer.WriteMsg(response); err != nil {
		logging.Log("answer a pod DNS query: %v", err)
	}
}

func (resolver *podResolver) forward(network string, request *dns.Msg) *dns.Msg {
	response, _, err := resolver.clients[network].ExchangeContext(context.Background(), request, resolver.upstream)
	if err == nil {
		response.Compress = true
		return response
	}
	failure := new(dns.Msg)
	failure.SetRcode(request, dns.RcodeServerFailure)
	return failure
}

const ResolverPath = "etc/resolv.conf"
