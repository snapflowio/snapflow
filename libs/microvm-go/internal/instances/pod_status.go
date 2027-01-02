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
	"reflect"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) refreshPodStatus(ctx context.Context, metadata *instancestore.Record) bool {
	if !records.ControlPlaneManaged(*metadata) {
		return false
	}
	status, err := m.launcher.VM(records.VMSpec(*metadata)).PodStatus(ctx)
	if err != nil {
		m.logger.DebugContext(ctx, "could not read pod status", "instance_id", metadata.ID, "error", err)
		return false
	}
	var readyAt *time.Time
	if status.ReadyAt != nil {
		observed := status.ReadyAt.UTC()
		readyAt = &observed
	}
	if sameInstant(metadata.WorkloadReadyAt, readyAt) && reflect.DeepEqual(metadata.Containers, status.Containers) {
		return false
	}
	metadata.WorkloadReadyAt = readyAt
	metadata.Containers = status.Containers
	return true
}

func (m *Manager) StatusChanged() <-chan struct{} {
	m.statusMu.Lock()
	defer m.statusMu.Unlock()
	return m.statusChanged
}

func (m *Manager) signalStatusChange() {
	m.statusMu.Lock()
	defer m.statusMu.Unlock()
	close(m.statusChanged)
	m.statusChanged = make(chan struct{})
}

func containerStatuses(metadata instancestore.Record) []guest.ContainerStatus {
	if len(metadata.Containers) > 0 {
		return metadata.Containers
	}
	statuses := make([]guest.ContainerStatus, 0, len(metadata.RawRequest.Pod.Containers))
	for _, container := range metadata.RawRequest.Pod.Containers {
		statuses = append(statuses, guest.ContainerStatus{Name: container.Name, State: guest.ContainerCreated})
	}
	return statuses
}

func sameInstant(left, right *time.Time) bool {
	if left == nil || right == nil {
		return left == right
	}
	return left.Equal(*right)
}
