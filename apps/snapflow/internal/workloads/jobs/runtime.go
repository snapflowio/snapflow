// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"io"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/benchmark"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/qualification"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type BuildLogs interface {
	Record(ctx context.Context, jobID string, release func(), work func(io.Writer) error) error
}

type Runtime interface {
	qualification.Runtime
	benchmark.Runtime
	BuildImage(context.Context, *apiclient.BuildImagePayload, io.Writer) (string, error)
	PrepareCompose(context.Context, *apiclient.PrepareComposePayload, io.Writer) (result *apiclient.PrepareComposeResult, filesImage string, err error)
	PublishImage(context.Context, *apiclient.PublishSnapshotPayload) error
	ImageInfo(context.Context, string) (vmruntime.ImageInfo, error)
	InspectImageInRegistry(context.Context, string, *apiclient.Registry) (vmruntime.ImageDigest, error)
	CreateSnapshot(context.Context, vmruntime.Assignment, string, *apiclient.Registry) (vmruntime.ImageInfo, error)
	RestartContainer(context.Context, vmruntime.Assignment, string) error
	RunCommand(context.Context, vmruntime.Assignment, apiclient.WorkloadCommand, io.Writer) (*apiclient.RunCommandResult, error)
	ExecToObject(context.Context, vmruntime.Assignment, *apiclient.ExecToObjectPayload, microvm.ObjectPartURL, io.Writer) (*apiclient.JobObjectResult, error)
	ExecFromObject(context.Context, vmruntime.Assignment, *apiclient.ExecFromObjectPayload, io.Writer) error
	ArchiveToObject(context.Context, vmruntime.Assignment, *apiclient.ArchiveToObjectPayload, microvm.ObjectPartURL) (*apiclient.JobObjectResult, error)
	ExtractFromObject(context.Context, vmruntime.Assignment, *apiclient.ExtractFromObjectPayload) error
	CreateWorkloadBackup(context.Context, vmruntime.Assignment, *apiclient.CreateWorkloadBackupPayload) (*apiclient.CreateWorkloadBackupResult, error)
	BackupVolumes(context.Context, vmruntime.Assignment, *apiclient.BackupVolumesPayload) (*apiclient.BackupVolumesResult, error)
	BackupDetachedVolume(context.Context, string, *apiclient.BackupDetachedVolumePayload) (*apiclient.BackupVolumesResult, error)
	DeleteVolume(context.Context, string) error
	ResizeVolume(context.Context, string, *apiclient.ResizeVolumePayload) error
	RestoreVolume(context.Context, string, *apiclient.RestoreVolumePayload) error
	FreeDiskSpace(context.Context) (*apiclient.FreeDiskSpaceResult, error)
	BuilderImage() string
	BenchmarkImage() string
}
