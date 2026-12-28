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

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type jobHandler func(*Executor, context.Context, assignedJob) (*apiclient.JobResult, error)

func jobHandlers() map[apiclient.JobType]jobHandler {
	return map[apiclient.JobType]jobHandler{
		apiclient.JobTypeCreateWorkloadBackup:      (*Executor).createWorkloadBackup,
		apiclient.JobTypeBackupVolumes:             (*Executor).backupVolumes,
		apiclient.JobTypeBackupDetachedVolume:      (*Executor).backupDetachedVolume,
		apiclient.JobTypeBuildImage:                (*Executor).buildImage,
		apiclient.JobTypePrepareCompose:            (*Executor).prepareCompose,
		apiclient.JobTypePublishSnapshot:           (*Executor).publishSnapshot,
		apiclient.JobTypeInspectSnapshotInRegistry: (*Executor).inspectSnapshotInRegistry,
		apiclient.JobTypeSnapshotWorkload:          (*Executor).snapshotWorkload,
		apiclient.JobTypeRestartContainer:          (*Executor).restartContainer,
		apiclient.JobTypeRunCommand:                (*Executor).runCommand,
		apiclient.JobTypeExecToObject:              (*Executor).execToObject,
		apiclient.JobTypeExecFromObject:            (*Executor).execFromObject,
		apiclient.JobTypeArchiveToObject:           (*Executor).archiveToObject,
		apiclient.JobTypeExtractFromObject:         (*Executor).extractFromObject,
		apiclient.JobTypeDeleteVolume:              (*Executor).deleteVolume,
		apiclient.JobTypeResizeVolume:              (*Executor).resizeVolume,
		apiclient.JobTypeRestoreVolume:             (*Executor).restoreVolume,
		apiclient.JobTypeQualifyMachine:            (*Executor).qualifyMachine,
		apiclient.JobTypeBenchmarkMachine:          (*Executor).benchmarkMachine,
		apiclient.JobTypeFreeDiskSpace:             (*Executor).freeDiskSpace,
	}
}

func (e *Executor) executeJob(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	handler, found := jobHandlers()[job.Type]
	if !found {
		return nil, fmt.Errorf("unknown job type: %s", job.Type)
	}
	payload := job.payload()
	if err := workload.ValidatePayload(&payload); err != nil {
		return nil, err
	}
	return handler(e, ctx, job)
}
