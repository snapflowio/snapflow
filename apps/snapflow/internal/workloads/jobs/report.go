// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (e *Executor) jobResult(job *apiclient.Job, result *apiclient.JobResult, failure error, duration time.Duration) state.JobResult {
	status := apiclient.JobStatusCompleted
	if failure != nil {
		status = apiclient.JobStatusFailed
	}
	update := apiclient.UpdateJobStatus{
		Status:          status,
		LeaseToken:      *job.LeaseToken,
		Attempt:         job.Attempt,
		ExecutionResult: executionResult(failure, duration, e.runtimeIdentity, e.releaseIdentity),
		ResultMetadata:  result,
	}
	if failure != nil {
		errorMessage := workload.BoundedReason(failure.Error(), workload.MaximumReasonLength)
		update.ErrorMessage = &errorMessage
	}
	return state.JobResult{JobID: job.Id, Update: update}
}
