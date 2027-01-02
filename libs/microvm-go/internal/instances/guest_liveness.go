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
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const (
	guestLivenessFailureThreshold = 5
	guestUnresponsiveReason       = "the workload VM guest stopped answering liveness checks"
)

type livenessRecord struct {
	startedAt time.Time
	failures  int
}

type guestLiveness struct {
	mu      sync.Mutex
	records map[string]livenessRecord
}

func newGuestLiveness() *guestLiveness {
	return &guestLiveness{records: make(map[string]livenessRecord)}
}

func (l *guestLiveness) observe(id string, startedAt time.Time, healthy bool) int {
	l.mu.Lock()
	defer l.mu.Unlock()
	if healthy {
		delete(l.records, id)
		return 0
	}
	record := l.records[id]
	if !record.startedAt.Equal(startedAt) {
		record = livenessRecord{startedAt: startedAt}
	}
	record.failures++
	if record.failures >= guestLivenessFailureThreshold {
		delete(l.records, id)
		return record.failures
	}
	l.records[id] = record
	return record.failures
}

func livenessSupervised(metadata instancestore.Record) bool {
	return records.ControlPlaneManaged(metadata) && metadata.RestartPolicy != nil && metadata.StartedAt != nil
}

func (m *Manager) gpuLost(ctx context.Context, metadata *instancestore.Record) (bool, error) {
	reason, err := m.gpuAllocator.Lost(records.GPUAssignments(metadata.GPUAssignments))
	if err != nil || reason == "" {
		return false, err
	}
	m.logger.WarnContext(ctx, "an instance lost its GPU; stopping it for restart", "instance_id", metadata.ID, "reason", reason)
	metadata.Termination = microvm.CrashedTermination(reason, time.Now())
	return true, m.recordUnexpectedExit(ctx, metadata)
}

func (m *Manager) guestUnresponsive(ctx context.Context, metadata *instancestore.Record) (bool, error) {
	if !livenessSupervised(*metadata) {
		return false, nil
	}
	pingErr := m.launcher.VM(records.VMSpec(*metadata)).PingGuest(ctx)
	failures := m.liveness.observe(metadata.ID, metadata.StartedAt.UTC(), pingErr == nil)
	if pingErr == nil {
		return false, nil
	}
	if failures < guestLivenessFailureThreshold {
		m.logger.DebugContext(ctx, "instance guest missed a liveness check", "instance_id", metadata.ID, "failures", failures, "error", pingErr)
		return false, nil
	}
	m.logger.WarnContext(ctx, "instance guest stopped answering liveness checks; stopping it for restart",
		"instance_id", metadata.ID, "failures", failures, "error", pingErr)
	metadata.Termination = microvm.CrashedTermination(guestUnresponsiveReason, time.Now())
	return true, m.recordUnexpectedExit(ctx, metadata)
}
