// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package admit

import (
	"context"
	"net/netip"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/tunnel-go/sourceip"
	"golang.org/x/time/rate"
)

type Result uint8

const (
	ResultAllowed Result = iota + 1
	ResultRateLimited
	ResultCapacity
	ResultDraining
)

type Counters struct {
	HTTPRequestActive      int64
	HTTPConnectionActive   int64
	HTTPStreamActive       int64
	TCPActive              int64
	RateRejected           uint64
	CapacityRejected       uint64
	DrainRejected          uint64
	SourceEntries          int
	SourceEvictions        uint64
	HTTPRequestHeadroom    int64
	HTTPConnectionHeadroom int64
	HTTPStreamHeadroom     int64
	TCPHeadroom            int64
	UDPFlowHeadroom        int64
}

type Controller struct {
	httpRate *protocolRate
	tcpRate  *protocolRate
	udpRate  *protocolRate

	basicAuthSourceRate *sourceBucketStore[netip.Addr]
	basicAuthOwnerRate  *sourceBucketStore[uuid.UUID]
	routeSourceRate     *sourceBucketStore[routeSource]

	httpRequest    *scopeLimiter
	httpConnection *scopeLimiter
	tlsClassifying *scopeLimiter
	httpStream     *scopeLimiter
	tcp            *scopeLimiter
	udpFlow        *scopeLimiter

	rateRejected     atomic.Uint64
	capacityRejected atomic.Uint64
	drainRejected    atomic.Uint64
	draining         atomic.Bool
}

func New() *Controller {
	return &Controller{
		httpRate:            newProtocolRate(httpSourceEntries, httpPerSourceRate, httpPerSourceBurst, httpGlobalRate, httpGlobalBurst),
		tcpRate:             newProtocolRate(tcpSourceEntries, tcpPerSourceRate, tcpPerSourceBurst, tcpGlobalRate, tcpGlobalBurst),
		udpRate:             newProtocolRate(udpSourceEntries, udpPerSourceRate, udpPerSourceBurst, udpGlobalRate, udpGlobalBurst),
		basicAuthSourceRate: newSourceBucketStore[netip.Addr](basicAuthSourceEntries, sourceIdleTTL),
		basicAuthOwnerRate:  newSourceBucketStore[uuid.UUID](basicAuthOwnerEntries, sourceIdleTTL),
		routeSourceRate:     newSourceBucketStore[routeSource](routeSourceRateEntries, sourceIdleTTL),
		httpRequest: newScopeLimiter(scopeLimits{
			global:             maximumHTTPRequests,
			interactiveReserve: httpRequestsInteractiveReserve,
			perSource:          httpRequestsPerSource,
			perOwner:           httpRequestsPerOwner,
			perRoute:           httpRequestsPerRoute,
			perBinding:         httpRequestsPerBinding,
		}),
		httpConnection: newScopeLimiter(scopeLimits{
			global:     maximumHTTPConnections,
			perSource:  httpConnectionsPerSource,
			perOwner:   maximumHTTPConnections,
			perRoute:   maximumHTTPConnections,
			perBinding: maximumHTTPConnections,
		}),
		tlsClassifying: newScopeLimiter(scopeLimits{
			global:     maximumTLSClassifying,
			perSource:  tlsClassifyingPerSource,
			perOwner:   maximumTLSClassifying,
			perRoute:   maximumTLSClassifying,
			perBinding: maximumTLSClassifying,
		}),
		httpStream: newScopeLimiter(scopeLimits{
			global:             maximumHTTPStreams,
			interactiveReserve: httpStreamsInteractiveReserve,
			perSource:          httpStreamsPerSource,
			perOwner:           httpStreamsPerOwner,
			perRoute:           httpStreamsPerRoute,
			perBinding:         httpStreamsPerBinding,
		}),
		tcp: newScopeLimiter(scopeLimits{
			global:     maximumTCPConnections,
			perSource:  tcpConnectionsPerSource,
			perOwner:   tcpConnectionsPerOwner,
			perRoute:   tcpConnectionsPerRoute,
			perBinding: tcpConnectionsPerBinding,
		}),
		udpFlow: newScopeLimiter(scopeLimits{
			global:     maximumUDPFlows,
			perSource:  udpFlowsPerSource,
			perOwner:   udpFlowsPerOwner,
			perRoute:   udpFlowsPerRoute,
			perBinding: udpFlowsPerBinding,
		}),
	}
}

func (controller *Controller) Run(ctx context.Context) error {
	ticker := time.NewTicker(pruneInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case now := <-ticker.C:
			controller.httpRate.prune(now)
			controller.tcpRate.prune(now)
			controller.udpRate.prune(now)
			controller.basicAuthSourceRate.prune(now)
			controller.basicAuthOwnerRate.prune(now)
			controller.routeSourceRate.prune(now)
		}
	}
}

func (controller *Controller) BeginDrain() {
	controller.draining.Store(true)
}

func (controller *Controller) IsDraining() bool {
	return controller.draining.Load()
}

func (controller *Controller) AdmitHTTP(
	source netip.Addr,
	scope Scope,
	streaming bool,
) (*Permit, Result) {
	limiter := controller.httpRequest
	if streaming {
		limiter = controller.httpStream
	}
	return controller.admit(controller.httpRate, limiter, source, scope, true)
}

func (controller *Controller) AllowHTTP(source netip.Addr) Result {
	if controller.rejectWhileDraining() {
		return ResultDraining
	}
	if !controller.allowRate(controller.httpRate, sourceip.Key(source), true) {
		return ResultRateLimited
	}
	return ResultAllowed
}

func (controller *Controller) AllowBasicAuthAttempt(source netip.Addr, owner uuid.UUID) Result {
	now := time.Now()
	if !controller.basicAuthSourceRate.allow(sourceip.Key(source), basicAuthPerSourceRate, basicAuthPerSourceBurst, now) ||
		!controller.basicAuthOwnerRate.allow(owner, basicAuthPerOwnerRate, basicAuthPerOwnerBurst, now) {
		controller.rateRejected.Add(1)
		return ResultRateLimited
	}
	return ResultAllowed
}

func (controller *Controller) AdmitHTTPConnection(
	source netip.Addr,
	trustedProxy bool,
) (*Permit, Result) {
	return controller.admit(nil, controller.httpConnection, source, Scope{}, !trustedProxy)
}

func (controller *Controller) AdmitTLSClassification(
	source netip.Addr,
	trustedProxy bool,
) (*Permit, Result) {
	return controller.admit(controller.httpRate, controller.tlsClassifying, source, Scope{}, !trustedProxy)
}

func (controller *Controller) AdmitTCP(
	source netip.Addr,
	scope Scope,
) (*Permit, Result) {
	return controller.admit(controller.tcpRate, controller.tcp, source, scope, true)
}

func (controller *Controller) AllowUDP(source netip.Addr, newFlow bool) Result {
	if newFlow && controller.rejectWhileDraining() {
		return ResultDraining
	}
	if !controller.allowRate(controller.udpRate, sourceip.Key(source), true) {
		return ResultRateLimited
	}
	return ResultAllowed
}

func (controller *Controller) AllowUDPRoutePacket(source netip.Addr, scope Scope, now time.Time) Result {
	if scope.SourceRate <= 0 {
		return ResultAllowed
	}
	key := routeSource{route: scope.Route, source: sourceip.Key(source)}
	if !controller.routeSourceRate.allow(key, rate.Limit(scope.SourceRate), scope.SourceRate*routeSourceBurstSeconds, now) {
		controller.rateRejected.Add(1)
		return ResultRateLimited
	}
	return ResultAllowed
}

func (controller *Controller) AdmitUDPFlow(
	source netip.Addr,
	scope Scope,
) (*Permit, Result) {
	return controller.admit(nil, controller.udpFlow, source, scope, true)
}

func (controller *Controller) admit(
	rate *protocolRate,
	limiter *scopeLimiter,
	source netip.Addr,
	scope Scope,
	perSource bool,
) (*Permit, Result) {
	if controller.rejectWhileDraining() {
		return nil, ResultDraining
	}
	source = sourceip.Key(source)
	if rate != nil && !controller.allowRate(rate, source, perSource) {
		return nil, ResultRateLimited
	}
	permit, admitted := limiter.acquire(source, scope, perSource)
	if !admitted {
		controller.capacityRejected.Add(1)
		return nil, ResultCapacity
	}
	return permit, ResultAllowed
}

func (controller *Controller) allowRate(rate *protocolRate, source netip.Addr, perSource bool) bool {
	if rate.allow(source, perSource, time.Now()) {
		return true
	}
	controller.rateRejected.Add(1)
	return false
}

func (controller *Controller) rejectWhileDraining() bool {
	if !controller.draining.Load() {
		return false
	}
	controller.drainRejected.Add(1)
	return true
}

func (controller *Controller) Snapshot() Counters {
	return Counters{
		HTTPRequestActive:    controller.httpRequest.active.Load(),
		HTTPConnectionActive: controller.httpConnection.active.Load(),
		HTTPStreamActive:     controller.httpStream.active.Load(),
		TCPActive:            controller.tcp.active.Load(),
		RateRejected:         controller.rateRejected.Load(),
		CapacityRejected:     controller.capacityRejected.Load(),
		DrainRejected:        controller.drainRejected.Load(),
		SourceEntries: controller.httpRate.size() + controller.tcpRate.size() + controller.udpRate.size() +
			controller.basicAuthSourceRate.size() + controller.basicAuthOwnerRate.size() + controller.routeSourceRate.size(),
		SourceEvictions: controller.httpRate.evictions() + controller.tcpRate.evictions() + controller.udpRate.evictions() +
			controller.basicAuthSourceRate.evictions.Load() + controller.basicAuthOwnerRate.evictions.Load() + controller.routeSourceRate.evictions.Load(),
		HTTPRequestHeadroom:    controller.httpRequest.headroom(),
		HTTPConnectionHeadroom: controller.httpConnection.headroom(),
		HTTPStreamHeadroom:     controller.httpStream.headroom(),
		TCPHeadroom:            controller.tcp.headroom(),
		UDPFlowHeadroom:        controller.udpFlow.headroom(),
	}
}
