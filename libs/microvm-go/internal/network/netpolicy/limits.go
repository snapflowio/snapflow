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

package netpolicy

import (
	"math"
	"time"
)

const (
	NewConnectionBurstFactor = 10
	DestinationRate          = 20
	DestinationBurst         = 100
	UDPFlowRate              = 200
	UDPFlowBurst             = 400
	ICMPRate                 = 10
	ICMPBurst                = 50
	BruteForceRatePerMinute  = 20
	BruteForceBurst          = 20
	ResolverTCPConnections   = 32
	ResolverQueries          = 64
	MaximumDatagramPayload   = math.MaxUint16 - ipv4HeaderBytes - udpHeaderBytes

	ipv4HeaderBytes = 20
	udpHeaderBytes  = 8

	MeterCapacity           = 65535
	DestinationMeterTimeout = 2 * time.Minute
	SensitiveMeterTimeout   = time.Minute
	RecentEndpointsCapacity = 16384
	RecentEndpointsTimeout  = time.Minute
	MiningFlowsCapacity     = 1024
	MiningFlowsTimeout      = 5 * time.Minute
	ResolvedAllowedCapacity = 16384

	InspectionMinimumBytes = 80
	InspectionCaptureBytes = 512
)

type Limits struct {
	Enforce                 bool
	PacketsPerSecond        uint32
	NewConnectionsPerSecond uint32
	MaxConnections          uint32
}
