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
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

type Runtime interface {
	qualification.Runtime
	benchmark.Runtime
	BuildImage(context.Context, *machinev1alpha1.BuildSnapshotPayload) (string, error)
	PublishImage(context.Context, *machinev1alpha1.PublishSnapshotPayload) error
	ImageInfo(context.Context, string) (sandboxruntime.ImageInfo, error)
	InspectImageInRegistry(context.Context, string, *machinev1alpha1.Registry) (sandboxruntime.ImageDigest, error)
	CreateSnapshot(context.Context, sandboxruntime.Assignment, string, *machinev1alpha1.Registry) (sandboxruntime.ImageInfo, error)
	CreateBackup(context.Context, sandboxruntime.Assignment, *machinev1alpha1.CreateBackupPayload) (*machinev1alpha1.CreateBackupResult, error)
	BackupVolumes(context.Context, sandboxruntime.Assignment, *machinev1alpha1.BackupVolumesPayload) (*machinev1alpha1.BackupVolumesResult, error)
	BackupDetachedVolume(context.Context, string, *machinev1alpha1.BackupDetachedVolumePayload) (*machinev1alpha1.BackupVolumesResult, error)
	DeleteVolume(context.Context, string) error
	ResizeVolume(context.Context, string, *machinev1alpha1.ResizeVolumePayload) error
	RestoreVolume(context.Context, string, *machinev1alpha1.RestoreVolumePayload) error
	BuilderImage() string
	BenchmarkImage() string
}
