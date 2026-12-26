// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (e *Executor) restartContainer(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().RestartContainer, "restart container")
	if err != nil {
		return nil, err
	}
	return nil, e.runtime.RestartContainer(ctx, assignmentOf(job, payload.AssignmentGeneration), payload.Container)
}
