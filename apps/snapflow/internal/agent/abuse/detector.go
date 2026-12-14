// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package abuse

import (
	"fmt"
	"math"
	"math/bits"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type trafficDelta struct {
	egress         uint64
	ingress        uint64
	machineIngress uint64
}

type history struct {
	previous microvm.AbuseSample
	cpu      []float64
	traffic  []trafficDelta
	streaks  map[apiclient.AbuseSignalKind]int
}

type windowDelta struct {
	counters         microvm.GuardCounters
	throttledQueries uint64
}

type counterRule struct {
	kind      apiclient.AbuseSignalKind
	count     func(windowDelta) uint64
	minimum   uint64
	hard      uint64
	sustained bool
	detail    string
}

func counterRules() []counterRule {
	return []counterRule{
		{
			kind: apiclient.AbuseSignalKindMiningPoolConnection, count: func(d windowDelta) uint64 { return d.counters.PoolBlocked },
			minimum: 1, hard: 1, detail: "%d packets to known mining pool addresses were dropped",
		},
		{
			kind: apiclient.AbuseSignalKindSmtpAttempts, count: func(d windowDelta) uint64 { return d.counters.SMTPBlocked },
			minimum: 1, hard: massSMTPAttempts, detail: "%d outbound mail connections were refused",
		},
		{
			kind: apiclient.AbuseSignalKindBruteForce, count: func(d windowDelta) uint64 { return d.counters.BruteForce },
			minimum: 1, detail: "%d login-port connections exceeded the per-target rate",
		},
		{
			kind: apiclient.AbuseSignalKindReflectionAttempts, count: func(d windowDelta) uint64 { return d.counters.ReflectionBlocked },
			minimum: reflectionAttemptsPerWindow, detail: "%d packets to reflection-prone UDP services were dropped",
		},
		{kind: apiclient.AbuseSignalKindConnectionFlood, count: func(d windowDelta) uint64 {
			return d.counters.NewConnectionLimited + d.counters.DestinationLimited + d.counters.ConnectionCapped + d.counters.UDPLimited
		}, minimum: floodDropsPerWindow, sustained: true, detail: "%d new connections exceeded the connection limits"},
		{
			kind: apiclient.AbuseSignalKindPacketFlood, count: func(d windowDelta) uint64 { return d.counters.PacketsLimited + d.counters.ICMPLimited },
			minimum: packetFloodDropsPerWindow, sustained: true, detail: "%d packets exceeded the packet rate limits",
		},
		{
			kind: apiclient.AbuseSignalKindDnsFlood, count: func(d windowDelta) uint64 { return d.throttledQueries },
			minimum: dnsFloodRefusalsPerWindow, sustained: true, detail: "%d DNS lookups exceeded the resolver limits",
		},
	}
}

func newHistory(sample microvm.AbuseSample) *history {
	return &history{previous: sample, streaks: make(map[apiclient.AbuseSignalKind]int)}
}

func (h *history) evaluate(sample microvm.AbuseSample) []apiclient.MachineAbuseFinding {
	previous := h.previous
	h.previous = sample
	counters := counterDeltas(sample.Guard.Counters, previous.Guard.Counters)
	window := windowDelta{
		counters:         counters,
		throttledQueries: delta(sample.Guard.Resolver.ThrottledQueries, previous.Guard.Resolver.ThrottledQueries),
	}
	elapsed := observedSpan(sample, previous)
	if elapsed > unobservedGapWindows*Window {
		clear(h.streaks)
	}
	var findings []apiclient.MachineAbuseFinding
	for _, rule := range counterRules() {
		count := rule.count(window)
		rate := scaleCount(count, Window, elapsed)
		if rate < rule.minimum {
			delete(h.streaks, rule.kind)
			continue
		}
		h.streaks[rule.kind]++
		if rule.sustained && h.streaks[rule.kind] < sustainedWindows {
			continue
		}
		severity := apiclient.AbuseSignalSeveritySoft
		if rule.hard > 0 && rate >= rule.hard {
			severity = apiclient.AbuseSignalSeverityHard
		}
		findings = append(findings, finding(rule.kind, severity, count, fmt.Sprintf(rule.detail, count)))
	}
	if hits := delta(sample.Guard.StratumHits, previous.Guard.StratumHits); hits > 0 {
		findings = append(findings, finding(apiclient.AbuseSignalKindStratumHandshake, apiclient.AbuseSignalSeverityHard,
			hits, fmt.Sprintf("%d mining protocol handshakes were blocked", hits)))
	}
	if queries := delta(sample.Guard.Resolver.BlockedQueries, previous.Guard.Resolver.BlockedQueries); queries > 0 {
		findings = append(findings, finding(apiclient.AbuseSignalKindMiningPoolDns, apiclient.AbuseSignalSeveritySoft,
			queries, fmt.Sprintf("%d lookups of mining pool domains were refused", queries)))
	}
	findings = append(findings, scanFindings(sample.Guard.Endpoints, counters, elapsed)...)
	findings = append(findings, h.profileFindings(sample, previous)...)
	return findings
}

func observedSpan(sample, previous microvm.AbuseSample) time.Duration {
	if previous.SampledAt.IsZero() {
		return Window
	}
	return max(sample.SampledAt.Sub(previous.SampledAt), Window)
}

func scaleCount(count uint64, target, elapsed time.Duration) uint64 {
	if target == elapsed {
		return count
	}
	high, low := bits.Mul64(count, uint64(target))
	low, carry := bits.Add64(low, uint64(elapsed)-1, 0)
	high += carry
	if high >= uint64(elapsed) {
		return math.MaxUint64
	}
	quotient, _ := bits.Div64(high, low, uint64(elapsed))
	return quotient
}

func scanFindings(
	endpoints microvm.EndpointSummary,
	counters microvm.GuardCounters,
	elapsed time.Duration,
) []apiclient.MachineAbuseFinding {
	var findings []apiclient.MachineAbuseFinding
	switch {
	case endpoints.Saturated:
		findings = append(findings, finding(apiclient.AbuseSignalKindHorizontalScan, apiclient.AbuseSignalSeverityHard,
			uint64(endpoints.Endpoints), fmt.Sprintf("the sandbox reached %d distinct endpoints in one minute", endpoints.Endpoints)))
	case endpoints.NonWebDestinations > horizontalScanDestinations:
		findings = append(findings, finding(apiclient.AbuseSignalKindHorizontalScan, apiclient.AbuseSignalSeveritySoft,
			uint64(endpoints.NonWebDestinations),
			fmt.Sprintf("the sandbox contacted %d distinct hosts on non-web ports in one minute", endpoints.NonWebDestinations)))
	}
	if endpoints.MaxPortsPerDestination > verticalScanPorts {
		findings = append(findings, finding(apiclient.AbuseSignalKindVerticalScan, apiclient.AbuseSignalSeveritySoft,
			uint64(endpoints.MaxPortsPerDestination),
			fmt.Sprintf("the sandbox probed %d ports on one host in one minute", endpoints.MaxPortsPerDestination)))
	}
	attemptsPerMinute := scaleCount(counters.TCPAttempts, time.Minute, elapsed)
	if attemptsPerMinute > failedConnectionsPerMinute &&
		float64(counters.TCPRefused) > failedConnectionRatio*float64(counters.TCPAttempts) {
		findings = append(findings, finding(apiclient.AbuseSignalKindFailedConnections, apiclient.AbuseSignalSeveritySoft,
			counters.TCPRefused, fmt.Sprintf("%d of %d connection attempts were refused", counters.TCPRefused, counters.TCPAttempts)))
	}
	return findings
}

func (h *history) profileFindings(sample, previous microvm.AbuseSample) []apiclient.MachineAbuseFinding {
	traffic := trafficDelta{
		egress:         delta(sample.InternetEgressBytes, previous.InternetEgressBytes),
		ingress:        delta(sample.InternetIngressBytes, previous.InternetIngressBytes),
		machineIngress: delta(sample.MachineIngressBytes, previous.MachineIngressBytes),
	}
	h.traffic = appendBounded(h.traffic, traffic, proxyHistoryWindows)
	var findings []apiclient.MachineAbuseFinding
	if utilization, ok := cpuUtilization(sample, previous); ok {
		h.cpu = appendBounded(h.cpu, utilization, miningProfileWindows)
		if h.miningProfile(traffic, sample.Guard.Endpoints) {
			findings = append(findings, finding(apiclient.AbuseSignalKindMiningProfile, apiclient.AbuseSignalSeveritySoft, 1,
				fmt.Sprintf("every vCPU stayed near %.0f%% for %d windows while holding %d low-traffic connections to mining ports",
					utilization*percentScale, len(h.cpu), sample.Guard.Endpoints.MiningPortFlows)))
		}
	} else {
		h.cpu = nil
	}
	if domains := sample.Guard.Resolver.DistinctDomains; domains > proxyDistinctDomains && h.proxyRelay() {
		findings = append(findings, finding(apiclient.AbuseSignalKindProxyRelay, apiclient.AbuseSignalSeveritySoft, uint64(domains),
			fmt.Sprintf("the sandbox resolved %d unrelated sites in an hour while relaying balanced traffic", domains)))
	}
	return findings
}

func (h *history) miningProfile(traffic trafficDelta, endpoints microvm.EndpointSummary) bool {
	if len(h.cpu) < miningProfileWindows || traffic.egress+traffic.ingress > miningMaximumTrafficBytes ||
		endpoints.MiningPortFlows < miningMinimumPortFlows {
		return false
	}
	var sum float64
	for _, value := range h.cpu {
		if value < miningCPUUtilization {
			return false
		}
		sum += value
	}
	mean := sum / float64(len(h.cpu))
	var variance float64
	for _, value := range h.cpu {
		variance += (value - mean) * (value - mean)
	}
	return math.Sqrt(variance/float64(len(h.cpu))) <= miningCPUDeviation
}

func (h *history) proxyRelay() bool {
	var total trafficDelta
	for _, window := range h.traffic {
		total.egress += window.egress
		total.ingress += window.ingress
		total.machineIngress += window.machineIngress
	}
	if total.egress+total.ingress < proxyMinimumHourlyBytes || total.ingress == 0 {
		return false
	}
	balance := float64(total.egress) / float64(total.ingress)
	return balance >= proxyBalanceLow && balance <= proxyBalanceHigh &&
		float64(total.machineIngress) <= proxyMaximumMachineIngressShare*float64(total.ingress)
}

func cpuUtilization(sample, previous microvm.AbuseSample) (float64, bool) {
	elapsed := sample.SampledAt.Sub(previous.SampledAt).Microseconds()
	if !sample.Running || !previous.Running || sample.VCPUs <= 0 || elapsed <= 0 || sample.CPUUsageMicros < previous.CPUUsageMicros {
		return 0, false
	}
	return float64(sample.CPUUsageMicros-previous.CPUUsageMicros) / float64(elapsed*sample.VCPUs), true
}

func counterDeltas(current, previous microvm.GuardCounters) microvm.GuardCounters {
	return microvm.GuardCounters{
		PacketsLimited:       delta(current.PacketsLimited, previous.PacketsLimited),
		NewConnectionLimited: delta(current.NewConnectionLimited, previous.NewConnectionLimited),
		DestinationLimited:   delta(current.DestinationLimited, previous.DestinationLimited),
		ConnectionCapped:     delta(current.ConnectionCapped, previous.ConnectionCapped),
		UDPLimited:           delta(current.UDPLimited, previous.UDPLimited),
		ICMPLimited:          delta(current.ICMPLimited, previous.ICMPLimited),
		SMTPBlocked:          delta(current.SMTPBlocked, previous.SMTPBlocked),
		DoTBlocked:           delta(current.DoTBlocked, previous.DoTBlocked),
		PoolBlocked:          delta(current.PoolBlocked, previous.PoolBlocked),
		ReflectionBlocked:    delta(current.ReflectionBlocked, previous.ReflectionBlocked),
		BruteForce:           delta(current.BruteForce, previous.BruteForce),
		TCPAttempts:          delta(current.TCPAttempts, previous.TCPAttempts),
		TCPRefused:           delta(current.TCPRefused, previous.TCPRefused),
	}
}

func delta(current, previous uint64) uint64 {
	if current < previous {
		return current
	}
	return current - previous
}

func appendBounded[T any](values []T, value T, limit int) []T {
	values = append(values, value)
	if len(values) > limit {
		values = values[len(values)-limit:]
	}
	return values
}

func finding(kind apiclient.AbuseSignalKind, severity apiclient.AbuseSignalSeverity, count uint64, detail string) apiclient.MachineAbuseFinding {
	return apiclient.MachineAbuseFinding{Kind: kind, Severity: severity, Count: int(min(count, math.MaxInt32)), Detail: detail}
}
