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
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) drainWorkload(ctx context.Context, metadata instancestore.Record, options microvm.StopRequest) (*guest.Termination, error) {
	if !records.ControlPlaneManaged(metadata) {
		return nil, nil
	}
	grace := options.PodGrace(metadata.RawRequest.Pod)
	instance := m.launcher.VM(records.VMSpec(metadata))
	termination, err := instance.DrainWorkload(ctx, guest.WorkloadStopRequest{
		GraceSeconds: int(grace / time.Second),
		Explicit:     options.GracePeriod != nil,
	})
	if err == nil {
		return &termination, nil
	}
	if ctx.Err() != nil {
		return nil, fmt.Errorf("wait for the workload to stop: %w", err)
	}
	m.logger.WarnContext(ctx, "the workload did not stop within its grace period; killing it", "instance_id", metadata.ID, "grace", grace.String(), "error", err)
	if killErr := instance.KillWorkload(ctx); killErr != nil {
		m.logger.WarnContext(ctx, "could not kill the workload after its grace period", "instance_id", metadata.ID, "error", killErr)
	}
	return killedAfterGraceTermination(grace), nil
}

func (m *Manager) forceKillWorkload(ctx context.Context, metadata instancestore.Record, runtimeState microvm.State) {
	if !records.ControlPlaneManaged(metadata) || runtimeState != microvm.StateStarted {
		return
	}
	instance := m.launcher.VM(records.VMSpec(metadata))
	if !instance.Running(ctx) {
		return
	}
	if err := instance.KillWorkload(ctx); err != nil {
		m.logger.WarnContext(ctx, "could not kill the workload before the force stop", "instance_id", metadata.ID, "error", err)
	}
}
