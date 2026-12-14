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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) drainWorkload(ctx context.Context, metadata instancestore.Record, options microvm.StopRequest) *guest.Termination {
	if !controlPlaneManaged(metadata) {
		return nil
	}
	grace := options.WorkloadGrace(metadata.RawRequest.Workload)
	instance := m.launcher.VM(vmSpec(metadata))
	termination, err := instance.DrainWorkload(ctx, guest.WorkloadStopRequest{
		GraceSeconds: int(grace / time.Second),
		Signal:       m.workloadStopSignal(ctx, metadata),
	})
	if err == nil {
		return drainedTermination(termination)
	}
	m.logger.WarnContext(ctx, "the workload did not stop within its grace period; killing it", "instance_id", metadata.ID, "grace", grace.String(), "error", err)
	if killErr := instance.KillWorkload(ctx); killErr != nil {
		m.logger.WarnContext(ctx, "could not kill the workload after its grace period", "instance_id", metadata.ID, "error", killErr)
	}
	return killedAfterGraceTermination(grace)
}

func (m *Manager) forceKillWorkload(ctx context.Context, metadata instancestore.Record, runtimeState microvm.State) {
	if !controlPlaneManaged(metadata) || runtimeState != microvm.StateStarted {
		return
	}
	instance := m.launcher.VM(vmSpec(metadata))
	if !instance.Running(ctx) {
		return
	}
	if err := instance.KillWorkload(ctx); err != nil {
		m.logger.WarnContext(ctx, "could not kill the workload before the force stop", "instance_id", metadata.ID, "error", err)
	}
}

func (m *Manager) workloadStopSignal(ctx context.Context, metadata instancestore.Record) string {
	imageStopSignal := ""
	record, err := m.instanceImageRecord(metadata)
	if err != nil {
		m.logger.WarnContext(ctx, "could not read the image stop signal; using the workload stop signal", "instance_id", metadata.ID, "error", err)
	} else {
		imageStopSignal = record.StopSignal
	}
	return vmSpec(metadata).WorkloadStopSignal(imageStopSignal)
}
