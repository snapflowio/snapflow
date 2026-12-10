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
	"io"
	"log/slog"
	"net"
	"net/netip"
	"strconv"
	"sync"
	"time"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go"
	"golang.org/x/net/netutil"
	"golang.org/x/net/publicsuffix"
	"golang.org/x/time/rate"
)

const (
	ResolverGuardPort       = uint16(15353)
	resolverExchangeTimeout = 5 * time.Second
	resolverDomainWindow    = time.Hour
	resolverDomainCapacity  = 4096
	resolverInstanceQueries = 64
	resolverGuardQueries    = 4096

	resolverInstanceQueryRate  = rate.Limit(200)
	resolverInstanceQueryBurst = 400
)

type resolverStats struct {
	blocked   uint64
	throttled uint64
	domains   map[string]time.Time
	inflight  chan struct{}
	rate      *rate.Limiter
}

type resolvedAnswer func(instanceID string, request, response *dns.Msg) error

type resolverStopped func(guard *resolverGuard)

type resolverGuard struct {
	logger    *slog.Logger
	upstreams *upstreamResolvers
	identify  func(netip.Addr) (string, bool)
	resolved  resolvedAnswer
	stopped   resolverStopped
	inflight  chan struct{}
	shutdown  chan struct{}
	stopOnce  sync.Once

	mu      sync.Mutex
	stats   map[string]*resolverStats
	servers []*dns.Server
}

func newResolverGuard(
	upstreams []string,
	identify func(netip.Addr) (string, bool),
	resolved resolvedAnswer,
	stopped resolverStopped,
	logger *slog.Logger,
) (*resolverGuard, error) {
	resolvers, err := newUpstreamResolvers(upstreams)
	if err != nil {
		return nil, err
	}
	return &resolverGuard{
		upstreams: resolvers,
		logger:    logger,
		identify:  identify,
		resolved:  resolved,
		stopped:   stopped,
		inflight:  make(chan struct{}, resolverGuardQueries),
		shutdown:  make(chan struct{}),
		stats:     make(map[string]*resolverStats),
	}, nil
}

func (guard *resolverGuard) start(ctx context.Context) error {
	address := net.JoinHostPort("", strconv.Itoa(int(ResolverGuardPort)))
	var listenConfig net.ListenConfig
	packetConn, err := listenConfig.ListenPacket(ctx, udpNetwork, address)
	if err != nil {
		return fmt.Errorf("listen for sandbox DNS on UDP %s: %w", address, err)
	}
	listener, err := listenConfig.Listen(ctx, tcpNetwork, address)
	if err != nil {
		return errors.Join(fmt.Errorf("listen for sandbox DNS on TCP %s: %w", address, err), packetConn.Close())
	}
	guard.servers = []*dns.Server{
		{PacketConn: packetConn, Handler: guard},
		{Listener: netutil.LimitListener(listener, resolverGuardQueries), Handler: guard},
	}
	for _, server := range guard.servers {
		go guard.serve(context.WithoutCancel(ctx), server)
	}
	return nil
}

func (guard *resolverGuard) serve(ctx context.Context, server *dns.Server) {
	err := server.ActivateAndServe()
	select {
	case <-guard.shutdown:
		return
	default:
	}
	guard.logger.Error("the sandbox DNS guard stopped; network maintenance restarts it", "error", err)
	guard.stop(ctx)
	guard.stopped(guard)
}

func (guard *resolverGuard) stop(ctx context.Context) {
	guard.stopOnce.Do(func() {
		close(guard.shutdown)
		for _, server := range guard.servers {
			if err := server.ShutdownContext(ctx); err != nil {
				guard.logger.Warn("could not shut down the sandbox DNS guard server; closed its socket", "error", errors.Join(err, closeServerSocket(server)))
			}
		}
	})
}

func closeServerSocket(server *dns.Server) error {
	var closers []io.Closer
	if server.PacketConn != nil {
		closers = append(closers, server.PacketConn)
	}
	if server.Listener != nil {
		closers = append(closers, server.Listener)
	}
	var failures []error
	for _, closer := range closers {
		if err := closer.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
			failures = append(failures, err)
		}
	}
	return errors.Join(failures...)
}

func (guard *resolverGuard) ServeDNS(writer dns.ResponseWriter, request *dns.Msg) {
	response := guard.answer(writer, request)
	if err := writer.WriteMsg(response); err != nil {
		guard.logger.Debug("could not answer a sandbox DNS query", "error", err)
	}
}

func (guard *resolverGuard) answer(writer dns.ResponseWriter, request *dns.Msg) *dns.Msg {
	source, err := netip.ParseAddrPort(writer.RemoteAddr().String())
	if err != nil {
		return failure(request, dns.RcodeRefused)
	}
	instanceID, known := guard.identify(source.Addr().Unmap())
	if !known {
		return failure(request, dns.RcodeRefused)
	}
	if !guard.withinRate(instanceID) {
		return failure(request, dns.RcodeRefused)
	}
	for _, question := range request.Question {
		if isMiningPoolDomain(question.Name) {
			guard.record(instanceID, "", true)
			return failure(request, dns.RcodeNameError)
		}
		guard.record(instanceID, question.Name, false)
		if isEncryptedDNSDomain(question.Name) {
			return failure(request, dns.RcodeNameError)
		}
	}
	release, admitted := guard.admit(instanceID)
	if !admitted {
		return failure(request, dns.RcodeRefused)
	}
	defer release()
	ctx, cancel := context.WithTimeout(context.Background(), resolverExchangeTimeout)
	defer cancel()
	response, err := guard.upstreams.forward(ctx, writer.RemoteAddr().Network(), request)
	if err != nil {
		guard.logger.Debug("the upstream resolvers did not answer a sandbox query", "instance_id", instanceID, "error", err)
		return failure(request, dns.RcodeServerFailure)
	}
	if response.Rcode != dns.RcodeSuccess {
		return response
	}
	if err := guard.resolved(instanceID, request, response); err != nil {
		guard.logger.Warn("could not allow the addresses of an allowed domain", "instance_id", instanceID, "error", err)
		return failure(request, dns.RcodeServerFailure)
	}
	return response
}

func (guard *resolverGuard) withinRate(instanceID string) bool {
	guard.mu.Lock()
	defer guard.mu.Unlock()
	stats := guard.statsLocked(instanceID)
	if stats.rate.Allow() {
		return true
	}
	stats.throttled++
	return false
}

func (guard *resolverGuard) admit(instanceID string) (func(), bool) {
	guard.mu.Lock()
	defer guard.mu.Unlock()
	stats := guard.statsLocked(instanceID)
	select {
	case stats.inflight <- struct{}{}:
	default:
		stats.throttled++
		return nil, false
	}
	select {
	case guard.inflight <- struct{}{}:
	default:
		<-stats.inflight
		stats.throttled++
		return nil, false
	}
	return func() {
		<-guard.inflight
		<-stats.inflight
	}, true
}

func (guard *resolverGuard) statsLocked(instanceID string) *resolverStats {
	stats, ok := guard.stats[instanceID]
	if !ok {
		stats = &resolverStats{
			domains:  make(map[string]time.Time),
			inflight: make(chan struct{}, resolverInstanceQueries),
			rate:     rate.NewLimiter(resolverInstanceQueryRate, resolverInstanceQueryBurst),
		}
		guard.stats[instanceID] = stats
	}
	return stats
}

func failure(request *dns.Msg, code int) *dns.Msg {
	response := new(dns.Msg)
	response.SetRcode(request, code)
	return response
}

func (guard *resolverGuard) record(instanceID, name string, blocked bool) {
	guard.mu.Lock()
	defer guard.mu.Unlock()
	stats := guard.statsLocked(instanceID)
	if blocked {
		stats.blocked++
		return
	}
	domain, err := publicsuffix.EffectiveTLDPlusOne(canonicalDomain(name))
	if err != nil {
		return
	}
	if _, seen := stats.domains[domain]; seen || len(stats.domains) < resolverDomainCapacity {
		stats.domains[domain] = time.Now()
	}
}

func (guard *resolverGuard) reading(instanceID string) microvm.ResolverReading {
	guard.mu.Lock()
	defer guard.mu.Unlock()
	stats, ok := guard.stats[instanceID]
	if !ok {
		return microvm.ResolverReading{}
	}
	cutoff := time.Now().Add(-resolverDomainWindow)
	for domain, seen := range stats.domains {
		if seen.Before(cutoff) {
			delete(stats.domains, domain)
		}
	}
	return microvm.ResolverReading{
		BlockedQueries: stats.blocked, ThrottledQueries: stats.throttled, DistinctDomains: len(stats.domains),
	}
}

func (guard *resolverGuard) forget(instanceID string) {
	guard.mu.Lock()
	defer guard.mu.Unlock()
	delete(guard.stats, instanceID)
}

func (guard *resolverGuard) resolveHosts(ctx context.Context, hosts []string) (map[string][]netip.Addr, map[string]error) {
	var (
		mu       sync.Mutex
		group    sync.WaitGroup
		resolved = make(map[string][]netip.Addr, len(hosts))
		failures = make(map[string]error)
	)
	for _, host := range hosts {
		group.Go(func() {
			response, err := guard.upstreams.lookupA(ctx, host)
			mu.Lock()
			defer mu.Unlock()
			switch {
			case errors.Is(err, errNoAddresses):
				resolved[host] = nil
			case err != nil:
				failures[host] = err
			default:
				resolved[host] = poolAddresses(response.Answer)
			}
		})
	}
	group.Wait()
	return resolved, failures
}

func poolAddresses(answers []dns.RR) []netip.Addr {
	var addresses []netip.Addr
	for _, answer := range answers {
		record, ok := answer.(*dns.A)
		if !ok {
			continue
		}
		if address, ok := netip.AddrFromSlice(record.A); ok && !addressIsProtected(address.Unmap()) {
			addresses = append(addresses, address.Unmap())
		}
	}
	return addresses
}
