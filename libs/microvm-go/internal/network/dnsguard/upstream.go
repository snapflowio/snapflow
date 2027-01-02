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

package dnsguard

import (
	"context"
	"errors"
	"fmt"
	"sync/atomic"
	"time"

	"github.com/miekg/dns"
)

const (
	UDPNetwork = "udp"
	TCPNetwork = "tcp"
)

var errNoAddresses = errors.New("the name has no addresses")

type upstreamResolvers struct {
	servers   []string
	clients   map[string]*dns.Client
	preferred atomic.Int64
}

func newUpstreamResolvers(values []string) (*upstreamResolvers, error) {
	servers := make([]string, 0, len(values))
	for _, value := range values {
		endpoint, err := trustedDNSEndpoint(value)
		if err != nil {
			return nil, fmt.Errorf("upstream resolver %q is not an IP address: %w", value, err)
		}
		servers = append(servers, endpoint)
	}
	if len(servers) == 0 {
		return nil, errors.New("at least one upstream resolver is required")
	}
	return &upstreamResolvers{
		servers: servers,
		clients: map[string]*dns.Client{UDPNetwork: {Net: UDPNetwork}, TCPNetwork: {Net: TCPNetwork}},
	}, nil
}

func (upstreams *upstreamResolvers) forward(ctx context.Context, network string, request *dns.Msg) (*dns.Msg, error) {
	client, known := upstreams.clients[network]
	if !known {
		return nil, fmt.Errorf("unsupported DNS transport %q", network)
	}
	return upstreams.exchange(ctx, func(ctx context.Context, server string) (*dns.Msg, error) {
		response, _, err := client.ExchangeContext(ctx, request, server)
		if err != nil {
			return nil, err
		}
		return response, upstreamFailure(response)
	})
}

func (upstreams *upstreamResolvers) lookupA(ctx context.Context, domain string) (*dns.Msg, error) {
	request := new(dns.Msg)
	request.SetQuestion(dns.Fqdn(domain), dns.TypeA)
	response, err := upstreams.exchange(ctx, func(ctx context.Context, server string) (*dns.Msg, error) {
		response, _, err := upstreams.clients[UDPNetwork].ExchangeContext(ctx, request, server)
		if err != nil {
			return nil, err
		}
		if response.Truncated {
			response, _, err = upstreams.clients[TCPNetwork].ExchangeContext(ctx, request, server)
			if err != nil {
				return nil, err
			}
		}
		return response, upstreamFailure(response)
	})
	if err != nil {
		return nil, err
	}
	if response.Rcode == dns.RcodeNameError {
		return nil, fmt.Errorf("%w: DNS response code %s", errNoAddresses, dns.RcodeToString[response.Rcode])
	}
	if response.Rcode != dns.RcodeSuccess {
		return nil, fmt.Errorf("DNS response code %s", dns.RcodeToString[response.Rcode])
	}
	if len(response.Answer) == 0 {
		return nil, fmt.Errorf("%w: empty DNS answer", errNoAddresses)
	}
	return response, nil
}

func upstreamFailure(response *dns.Msg) error {
	if response.Rcode == dns.RcodeServerFailure || response.Rcode == dns.RcodeRefused {
		return fmt.Errorf("DNS response code %s", dns.RcodeToString[response.Rcode])
	}
	return nil
}

func (upstreams *upstreamResolvers) exchange(
	ctx context.Context,
	attempt func(context.Context, string) (*dns.Msg, error),
) (*dns.Msg, error) {
	count := len(upstreams.servers)
	first := int(upstreams.preferred.Load())
	failures := make([]error, 0, count)
	for offset := range count {
		index := (first + offset) % count
		attemptContext, cancel := deadlineShare(ctx, count-offset)
		response, err := attempt(attemptContext, upstreams.servers[index])
		cancel()
		if err == nil {
			upstreams.preferred.Store(int64(index))
			return response, nil
		}
		failures = append(failures, fmt.Errorf("%s: %w", upstreams.servers[index], err))
		if ctx.Err() != nil {
			break
		}
	}
	return nil, errors.Join(failures...)
}

func deadlineShare(ctx context.Context, remainingAttempts int) (context.Context, context.CancelFunc) {
	deadline, ok := ctx.Deadline()
	if !ok {
		return context.WithCancel(ctx)
	}
	return context.WithDeadline(ctx, time.Now().Add(time.Until(deadline)/time.Duration(remainingAttempts)))
}
