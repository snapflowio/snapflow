// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (e *Executor) createBackup(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().CreateBackup, "create backup")
	if err != nil {
		return nil, err
	}
	assignment := sandboxruntime.Assignment{SandboxID: job.ResourceId, Generation: payload.AssignmentGeneration}
	result, err := e.runtime.CreateBackup(ctx, assignment, payload)
	if err != nil {
		return nil, workload.FormatRecoverableError(err)
	}
	e.adoptExported(ctx, payload.Snapshot)
	return &apiclient.JobResult{CreateBackup: result}, nil
}

func (e *Executor) backupVolumes(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().BackupVolumes, "backup volumes")
	if err != nil {
		return nil, err
	}
	assignment := sandboxruntime.Assignment{SandboxID: job.ResourceId, Generation: payload.AssignmentGeneration}
	result, err := e.runtime.BackupVolumes(ctx, assignment, payload)
	if err != nil {
		return nil, workload.FormatRecoverableError(err)
	}
	return &apiclient.JobResult{BackupVolumes: result}, nil
}

func (e *Executor) backupDetachedVolume(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().BackupDetachedVolume, "backup detached volume")
	if err != nil {
		return nil, err
	}
	result, err := e.runtime.BackupDetachedVolume(ctx, job.ResourceId, payload)
	if err != nil {
		return nil, workload.FormatRecoverableError(err)
	}
	return &apiclient.JobResult{BackupDetachedVolume: result}, nil
}
