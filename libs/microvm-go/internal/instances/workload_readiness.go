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
	"time"

	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) refreshWorkloadReadiness(ctx context.Context, metadata *instancestore.Record) bool {
	if !controlPlaneManaged(*metadata) {
		return false
	}
	status, err := m.launcher.VM(vmSpec(*metadata)).WorkloadReadiness(ctx)
	if err != nil {
		m.logger.DebugContext(ctx, "could not read workload readiness", "instance_id", metadata.ID, "error", err)
		return false
	}
	var readyAt *time.Time
	if status.Ready && status.ReadyAt != nil {
		observed := status.ReadyAt.UTC()
		readyAt = &observed
	}
	if sameInstant(metadata.WorkloadReadyAt, readyAt) {
		return false
	}
	metadata.WorkloadReadyAt = readyAt
	return true
}

func sameInstant(left, right *time.Time) bool {
	if left == nil || right == nil {
		return left == right
	}
	return left.Equal(*right)
}
