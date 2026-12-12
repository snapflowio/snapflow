// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package admit

import (
	"net/netip"

	"github.com/snapflowio/edge/internal/routes"
)

type Scope struct {
	Owner       string
	Route       string
	Binding     string
	Interactive bool
	SourceLimit int
	SourceRate  int
}

type routeSource struct {
	route  string
	source netip.Addr
}

func RouteScope(route routes.Base) Scope {
	return Scope{
		Owner:       route.OwnerID.String(),
		Route:       route.BackendID.String(),
		Binding:     route.BindingID.String(),
		Interactive: route.Interactive,
	}
}

func TCPScope(route routes.TCP) Scope {
	scope := RouteScope(route.Base)
	scope.SourceLimit = route.Policy.ConnectionsPerSource
	return scope
}

func UDPScope(route routes.UDP) Scope {
	scope := RouteScope(route.Base)
	scope.SourceLimit = route.Policy.FlowsPerSource
	scope.SourceRate = route.Policy.PacketsPerSecondPerSource
	return scope
}
