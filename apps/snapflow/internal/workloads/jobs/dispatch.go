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
	"time"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const (
	shortJobTimeout = 30 * time.Minute
	quickJobTimeout = 5 * time.Minute
)

type jobHandler func(*Executor, context.Context, *apiclient.Job) (any, error)

func jobHandlers() map[apiclient.JobType]jobHandler {
	return map[apiclient.JobType]jobHandler{
		apiclient.JobTypeCreateBackup:              (*Executor).createBackup,
		apiclient.JobTypeBackupVolumes:             (*Executor).backupVolumes,
		apiclient.JobTypeBuildSnapshot:             (*Executor).buildSnapshot,
		apiclient.JobTypePublishSnapshot:           (*Executor).publishSnapshot,
		apiclient.JobTypeInspectSnapshotInRegistry: (*Executor).inspectSnapshotInRegistry,
		apiclient.JobTypeSnapshotSandbox:           (*Executor).snapshotSandbox,
		apiclient.JobTypeDeleteVolume:              (*Executor).deleteVolume,
		apiclient.JobTypeResizeVolume:              (*Executor).resizeVolume,
		apiclient.JobTypeRestoreVolume:             (*Executor).restoreVolume,
		apiclient.JobTypeQualifyMachine:            (*Executor).qualifyMachine,
		apiclient.JobTypeBenchmarkMachine:          (*Executor).benchmarkMachine,
	}
}

func jobTimeouts() map[apiclient.JobType]time.Duration {
	return map[apiclient.JobType]time.Duration{
		apiclient.JobTypeInspectSnapshotInRegistry: quickJobTimeout,
		apiclient.JobTypeDeleteVolume:              shortJobTimeout,
		apiclient.JobTypeResizeVolume:              shortJobTimeout,
	}
}

func (e *Executor) executeJob(ctx context.Context, job *apiclient.Job) (any, error) {
	handler, found := jobHandlers()[job.Type]
	if !found {
		return nil, fmt.Errorf("unknown job type: %s", job.Type)
	}
	if timeout, bounded := jobTimeouts()[job.Type]; bounded {
		var cancel context.CancelFunc
		ctx, cancel = workload.WithOperationDeadline(ctx, timeout)
		defer cancel()
	}
	result, err := handler(e, ctx, job)
	return result, workload.OperationResult(ctx, err)
}
