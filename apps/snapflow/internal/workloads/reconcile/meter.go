// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type UsageMeter interface {
	Flush(context.Context, vmruntime.Assignment)
	Sample(vmruntime.Assignment)
	Prepare(context.Context, vmruntime.Assignment, apiclient.WorkloadResources) func()
}

func (run *run) meter(ctx context.Context) {
	run.flush(ctx, run.assignment.Generation)
}

func (run *run) flush(ctx context.Context, generation int) {
	if run.local != nil {
		return
	}
	run.converger.meter.Flush(ctx, vmruntime.Assignment{WorkloadID: run.assignment.WorkloadID, Generation: generation})
}

func (run *run) sample() {
	if run.local != nil {
		return
	}
	run.converger.meter.Sample(run.assignment)
}

func (run *run) prepare(ctx context.Context) func() {
	if run.local != nil {
		return func() {}
	}
	return run.converger.meter.Prepare(ctx, run.assignment, run.desired.Spec.Resources)
}
