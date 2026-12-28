// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/edge/internal/telemetry"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type API interface {
	Routes(context.Context, string) (RouteRead, error)
	Heartbeat(context.Context, apiclient.EdgeHeartbeat) (*apiclient.EdgeHeartbeatResponse, error)
}

type RouteStore interface {
	Load() *routes.Snapshot
	Apply(*apiclient.EdgeRouteSnapshot) error
	RecordRefreshFailure()
}

type HostSampler interface {
	Sample() (telemetry.HostSample, error)
}

type Capacity interface {
	Ready() bool
	SessionCount() int32
	TCPConnectionCount() int32
	FlowCount() int32
	OperationalMetrics() OperationalMetrics
}

type Tunnels interface {
	BindingAcknowledgements() []apiclient.EdgeBindingAcknowledgement
	DrainedBackends() []uuid.UUID
	TunnelStatusChanges() <-chan struct{}
}

type AccessSessions interface {
	ReportAccessSessions() []uuid.UUID
	ConfirmAccessSession(uuid.UUID, time.Time)
	RevokeAccessSessions([]uuid.UUID)
}

type listeners interface {
	ListenerStatuses() []apiclient.EdgeRouteListenerStatus
	ListenerStatusChanges() <-chan struct{}
}

type Status interface {
	Capacity
	Tunnels
	AccessSessions
	listeners
}

type OperationalMetrics struct {
	RouteCount                  int
	TunnelHeadroom              int
	HTTPRequests                int32
	HTTPRequestHeadroom         int
	HTTPConnections             int32
	HTTPConnectionHeadroom      int
	HTTPStreams                 int32
	HTTPStreamHeadroom          int
	TCPConnectionHeadroom       int
	UDPFlowHeadroom             int
	AdmissionRateRejections     uint64
	AdmissionCapacityRejections uint64
	AdmissionDrainRejections    uint64
	SourceAdmissionEntries      int
	SourceAdmissionEvictions    uint64
	DatagramsDelivered          uint64
	DatagramsDropped            uint64
	DatagramsFailed             uint64
}
