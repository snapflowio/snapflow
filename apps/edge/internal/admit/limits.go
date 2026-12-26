// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package admit

import "time"

const (
	maximumHTTPRequests    = 20_000
	maximumHTTPConnections = 50_000
	maximumHTTPStreams     = 4_000
	maximumTCPConnections  = 100_000
	maximumUDPFlows        = 100_000
	maximumTLSClassifying  = 8_192
)

const (
	httpPerSourceRate              = 100
	httpPerSourceBurst             = 200
	httpGlobalRate                 = 10_000
	httpGlobalBurst                = 20_000
	httpSourceEntries              = 65_536
	httpRequestsPerSource          = 500
	httpRequestsPerOwner           = 4_000
	httpRequestsPerRoute           = 2_000
	httpRequestsPerBinding         = 4_000
	httpRequestsInteractiveReserve = 400
	httpConnectionsPerSource       = 2_000
	tlsClassifyingPerSource        = 64
	httpStreamsPerSource           = 500
	httpStreamsPerOwner            = 2_500
	httpStreamsPerRoute            = 2_000
	httpStreamsPerBinding          = 3_000
	httpStreamsInteractiveReserve  = 400
	tcpPerSourceRate               = 200
	tcpPerSourceBurst              = 400
	tcpGlobalRate                  = 20_000
	tcpGlobalBurst                 = 40_000
	tcpSourceEntries               = 65_536
	tcpConnectionsPerSource        = 2_000
	tcpConnectionsPerOwner         = 20_000
	tcpConnectionsPerRoute         = 10_000
	tcpConnectionsPerBinding       = 20_000
	udpPerSourceRate               = 4_000
	udpPerSourceBurst              = 8_000
	udpGlobalRate                  = 1_000_000
	udpGlobalBurst                 = 2_000_000
	udpSourceEntries               = 65_536
	udpFlowsPerSource              = 2_000
	udpFlowsPerOwner               = 20_000
	udpFlowsPerRoute               = 10_000
	udpFlowsPerBinding             = 20_000
	basicAuthPerSourceRate         = 1
	basicAuthPerSourceBurst        = 20
	basicAuthPerOwnerRate          = 20
	basicAuthPerOwnerBurst         = 100
	basicAuthSourceEntries         = 65_536
	basicAuthOwnerEntries          = 65_536
	sourceIdleTTL                  = 2 * time.Minute
	pruneInterval                  = time.Minute
	routeSourceRateEntries         = 65_536
	routeSourceBurstSeconds        = 1
)

const (
	UDPReflectionInitialAllowance = 1_200
	UDPReflectionReplyRatio       = 3
	UDPReflectionWarmupPackets    = 8
)
