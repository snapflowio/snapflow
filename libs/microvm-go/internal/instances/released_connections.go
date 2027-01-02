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

package instances

import (
	"context"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
)

const maximumReleasedConnectionReadings = 1024

type releasedConnections struct {
	mu       sync.Mutex
	readings []microvm.ConnectionRelease
	dropped  bool
}

func (released *releasedConnections) add(reading microvm.ConnectionRelease) {
	released.mu.Lock()
	defer released.mu.Unlock()
	if len(released.readings) >= maximumReleasedConnectionReadings {
		released.readings = released.readings[1:]
		released.dropped = true
	}
	released.readings = append(released.readings, reading)
}

func (released *releasedConnections) drain() microvm.ConnectionReleases {
	released.mu.Lock()
	defer released.mu.Unlock()
	batch := microvm.ConnectionReleases{Readings: released.readings, Complete: !released.dropped}
	released.readings = nil
	released.dropped = false
	return batch
}

func (m *Manager) captureReleasedConnections(ctx context.Context, metadata instancestore.Record) {
	if metadata.Network == nil || metadata.TemplateSeed {
		return
	}
	connections, err := m.networks.ReadConnections(ctx, (*addressing.Allocation)(metadata.Network))
	if err != nil {
		m.logger.WarnContext(ctx, "could not take the final connection sample before network release",
			"instance_id", metadata.ID, "error", err)
	}
	m.released.add(microvm.ConnectionRelease{
		InstanceID: metadata.ID, BuildTenant: metadata.BuildTenant, ReleasedAt: time.Now().UTC(), Connections: connections, Complete: err == nil,
	})
}

func (m *Manager) ReleasedConnections() microvm.ConnectionReleases {
	return m.released.drain()
}
