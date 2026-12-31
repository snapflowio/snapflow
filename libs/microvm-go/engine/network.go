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

package engine

import (
	"context"
	"net/netip"

	"github.com/snapflowio/microvm-go"
)

type Network struct {
	engine *Engine
}

func (s Network) SetTrafficPolicy(ctx context.Context, policy microvm.TrafficPolicy) error {
	return s.engine.networks.SetTrafficPolicy(ctx, policy)
}

func (s Network) SetPublicAddresses(ctx context.Context, addresses, edgeAddresses []netip.Addr) error {
	s.engine.images.DenyRegistryAddresses(addresses)
	return s.engine.networks.SetPublicAddresses(ctx, addresses, edgeAddresses)
}

func (s Network) SetEnvironments(ctx context.Context, environments []microvm.Environment) error {
	return s.engine.manager.SetEnvironments(ctx, environments)
}

func (s Network) ReleasedConnections() microvm.ConnectionReleases {
	return s.engine.manager.ReleasedConnections()
}
