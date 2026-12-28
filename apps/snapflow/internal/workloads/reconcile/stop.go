// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"log/slog"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (run *run) stop(ctx context.Context, current microvm.State, pending pendingSpec) error {
	request := stopRequest(run.desired.Directives)
	if err := run.step(operationStop, func() error { return run.converger.runtime.Stop(ctx, run.assignment, request) }); err != nil {
		return err
	}
	if current != microvm.StateStopped {
		run.meter(ctx)
	}
	return run.applySpec(ctx, pending)
}

func (run *run) stopBeforeDestroy(ctx context.Context) {
	request := stopRequest(run.desired.Directives)
	err := run.step(operationStop, func() error { return run.converger.runtime.Stop(ctx, run.assignment, request) })
	if err != nil {
		slog.WarnContext(ctx, "the workload did not stop cleanly before its destruction",
			slog.String("workload_id", run.assignment.WorkloadID), slog.Any("error", err))
	}
}

func stopRequest(directives *apiclient.WorkloadDirectives) vmruntime.StopRequest {
	if directives == nil {
		return vmruntime.StopRequest{}
	}
	request := vmruntime.StopRequest{Force: directives.ForceStop}
	if directives.StopGracePeriodSeconds != nil {
		grace := time.Duration(*directives.StopGracePeriodSeconds) * time.Second
		request.GracePeriod = &grace
	}
	return request
}

func forcesStop(desired *apiclient.DesiredWorkload) bool {
	return desired.Directives != nil && desired.Directives.ForceStop
}

func (run *run) keepStopped(ctx context.Context) error {
	return run.step(operationStop, func() error {
		return run.converger.runtime.Stop(ctx, run.assignment, vmruntime.StopRequest{})
	})
}
