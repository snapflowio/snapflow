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
	"maps"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

func (s *Sandbox) reading() Reading {
	now := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	s.recentEndpoints.expire(now)
	s.miningFlows.expire(now)
	s.connections.expire(now)
	summary := netpolicy.SummarizeEndpoints(slices.Collect(maps.Keys(s.recentEndpoints.expiries)))
	summary.MiningPortFlows = len(s.miningFlows.expiries)
	return Reading{Meter: s.meter, Guard: microvm.GuardReading{
		Counters: s.guard, Endpoints: summary, StratumHits: s.stratumHits, Connections: s.connectionRecords(), Available: true,
	}}
}

func (s *Sandbox) connectionRecords() []microvm.ConnectionRecord {
	records := make([]microvm.ConnectionRecord, 0, len(s.connections.expiries))
	for connection := range s.connections.expiries {
		protocol := microvm.ConnectionProtocolTCP
		if connection.protocol == netpolicy.ProtocolUDP {
			protocol = microvm.ConnectionProtocolUDP
		}
		records = append(records, microvm.ConnectionRecord{Protocol: protocol, Address: connection.remote.Addr(), Port: connection.remote.Port()})
	}
	return records
}
