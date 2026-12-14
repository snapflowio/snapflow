// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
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

func stopRequest(directives *apiclient.SandboxDirectives) sandboxruntime.StopRequest {
	if directives == nil {
		return sandboxruntime.StopRequest{}
	}
	request := sandboxruntime.StopRequest{Force: directives.ForceStop}
	if directives.StopGracePeriodSeconds != nil {
		grace := time.Duration(*directives.StopGracePeriodSeconds) * time.Second
		request.GracePeriod = &grace
	}
	return request
}

func forcesStop(desired *apiclient.DesiredSandbox) bool {
	return desired.Directives != nil && desired.Directives.ForceStop
}

func (run *run) keepStopped(ctx context.Context) error {
	return run.step(operationStop, func() error {
		return run.converger.runtime.Stop(ctx, run.assignment, sandboxruntime.StopRequest{})
	})
}
