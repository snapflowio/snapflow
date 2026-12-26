// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"fmt"

	"github.com/snapflowio/snapflow/internal/workloads/jobs/qualification"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (e *Executor) qualifyMachine(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	request, err := workload.RequirePayload(job.payload().QualifyMachine, "qualify machine")
	if err != nil {
		return nil, err
	}
	evidence, err := qualification.Run(ctx, qualification.Config{
		Runtime: e.runtime, LocalRuntimes: e.localRuntimes, Converger: e.converger, Identity: e.identity,
		SessionID: e.session.ID, SessionGeneration: int(e.session.Generation),
		ReleaseDigest: e.releaseIdentity, WorkDirectory: e.qualificationDirectory,
		ProveIsolation: e.proveIsolation, Logger: e.log,
	}, qualification.Challenge{Request: request, RawPayload: job.rawPayload})
	if err != nil {
		return nil, fmt.Errorf("execute machine qualification: %w", err)
	}
	return &apiclient.JobResult{QualifyMachine: evidence}, nil
}
