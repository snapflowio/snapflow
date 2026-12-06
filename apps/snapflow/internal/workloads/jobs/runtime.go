// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/jobs/benchmark"
	"github.com/snapflowio/snapflow/internal/workloads/jobs/qualification"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type Runtime interface {
	qualification.Runtime
	benchmark.Runtime
	BuildImage(context.Context, *apiclient.BuildSnapshotPayload) (string, error)
	PublishImage(context.Context, *apiclient.PublishSnapshotPayload) error
	ImageInfo(context.Context, string) (sandboxruntime.ImageInfo, error)
	InspectImageInRegistry(context.Context, string, *apiclient.Registry) (sandboxruntime.ImageDigest, error)
	CreateSnapshot(context.Context, sandboxruntime.Assignment, string, *apiclient.Registry) (sandboxruntime.ImageInfo, error)
	CreateBackup(context.Context, sandboxruntime.Assignment, *apiclient.CreateBackupPayload) (*apiclient.CreateBackupResult, error)
	BackupVolumes(context.Context, sandboxruntime.Assignment, *apiclient.BackupVolumesPayload) (*apiclient.BackupVolumesResult, error)
	BackupDetachedVolume(context.Context, string, *apiclient.BackupDetachedVolumePayload) (*apiclient.BackupVolumesResult, error)
	DeleteVolume(context.Context, string) error
	ResizeVolume(context.Context, string, *apiclient.ResizeVolumePayload) error
	RestoreVolume(context.Context, string, *apiclient.RestoreVolumePayload) error
	BuilderImage() string
	BenchmarkImage() string
}
