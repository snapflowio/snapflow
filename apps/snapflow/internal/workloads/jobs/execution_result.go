// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"time"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func executionResult(
	err error,
	duration time.Duration,
	runtimeIdentity string,
	releaseIdentity string,
) apiclient.JobExecutionResultDto {
	classification := workload.Classify(err)
	diagnostic := string(classification.Code)
	outcome := apiclient.JobExecutionResultDtoOutcomeFailed
	if err == nil {
		outcome = apiclient.JobExecutionResultDtoOutcomeSucceeded
	}
	timings := map[string]float64{
		workload.TimingTotal: workload.DurationMilliseconds(duration),
	}
	return apiclient.JobExecutionResultDto{
		SchemaVersion:   apiclient.JobExecutionResultDtoSchemaVersionN1,
		Outcome:         outcome,
		Phase:           classification.Phase,
		ErrorCode:       classification.Code,
		Retryable:       classification.Retryable,
		RuntimeIdentity: runtimeIdentity,
		ReleaseIdentity: releaseIdentity,
		TimingsMs:       &timings,
		Diagnostic:      &diagnostic,
	}
}
