// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (runtime *Runtime) ListVolumes(ctx context.Context) ([]microvm.Volume, error) {
	return runtime.engine.Volumes().List(ctx)
}

func (runtime *Runtime) DeleteVolume(ctx context.Context, id string) error {
	err := runtime.engine.Volumes().Delete(ctx, id)
	if errors.Is(err, microvm.ErrNotFound) {
		return nil
	}
	return err
}

func (runtime *Runtime) ResizeVolume(ctx context.Context, id string, request *apiclient.ResizeVolumePayload) error {
	if _, err := runtime.engine.Volumes().Resize(ctx, id, int64(request.TargetSizeGiB)); err != nil {
		return err
	}
	return nil
}

func (runtime *Runtime) RestoreVolume(ctx context.Context, id string, request *apiclient.RestoreVolumePayload) error {
	if _, err := runtime.engine.Volumes().Ensure(ctx, microvm.EnsureVolumeRequest{
		ID: id, SizeGiB: int64(request.SizeGiB), Filesystem: string(request.Filesystem),
	}); err != nil {
		return fmt.Errorf("ensure restore destination: %w", err)
	}
	return runtime.engine.Volumes().Restore(ctx, id, toMicroVMRestoreBackup(ctx, request.Backup))
}

func toMicroVMVolumes(values []apiclient.VolumeAttachment) []microvm.VolumeAttachment {
	attachments := make([]microvm.VolumeAttachment, 0, len(values))
	for _, value := range values {
		attachment := microvm.VolumeAttachment{
			ID: value.VolumeId.String(), SizeGiB: int64(value.SizeGiB),
			Filesystem: string(value.Filesystem), MountPath: value.MountPath,
			Generation: uint64(value.Generation), FencingToken: value.FencingToken.String(),
		}
		if value.Subpath != nil {
			attachment.Subpath = *value.Subpath
		}
		attachments = append(attachments, attachment)
	}
	return attachments
}

func toMicroVMRestoreBackup(ctx context.Context, backup apiclient.RestoreVolumeBackup) microvm.RestoreVolumeRequest {
	packs := make([]microvm.VolumeBackupObject, 0, len(backup.Packs))
	for _, pack := range backup.Packs {
		packs = append(packs, backupObjectValue(pack, workload.CurrentPackURL(ctx, pack)))
	}
	return microvm.RestoreVolumeRequest{
		Manifest: backupObjectValue(backup.Manifest, workload.CurrentManifestURL(ctx, backup.Manifest)), Packs: packs,
		ExpectedVolumeSizeBytes: backup.ExpectedVolumeSizeBytes,
	}
}
