// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (runtime *Runtime) CreateWorkloadBackup(
	ctx context.Context,
	assignment Assignment,
	request *apiclient.CreateWorkloadBackupPayload,
) (*apiclient.CreateWorkloadBackupResult, error) {
	reference, err := registryImageReference(request.Snapshot, &request.Registry)
	if err != nil {
		return nil, err
	}
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return nil, err
	}
	exported, err := runtime.engine.Instances().ExportImage(ctx, assignment.WorkloadID, microvm.ExportImageRequest{
		Source:    microvm.ExportQuiesced,
		Reference: reference,
		Registry:  toMicroVMRegistry(ctx, &request.Registry),
	})
	if err != nil {
		return nil, err
	}
	backups, err := runtime.backupInstanceVolumes(ctx, assignment.WorkloadID, request.VolumeBackups)
	if err != nil {
		return nil, err
	}
	return &apiclient.CreateWorkloadBackupResult{VolumeBackups: backups, BackupSizeBytes: exported.SizeBytes}, nil
}

func (runtime *Runtime) BackupVolumes(
	ctx context.Context,
	assignment Assignment,
	request *apiclient.BackupVolumesPayload,
) (*apiclient.BackupVolumesResult, error) {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return nil, err
	}
	backups, err := runtime.backupInstanceVolumes(ctx, assignment.WorkloadID, request.VolumeBackups)
	if err != nil {
		return nil, err
	}
	return &apiclient.BackupVolumesResult{VolumeBackups: backups}, nil
}

func (runtime *Runtime) BackupDetachedVolume(
	ctx context.Context,
	volumeID string,
	request *apiclient.BackupDetachedVolumePayload,
) (*apiclient.BackupVolumesResult, error) {
	volume := request.VolumeBackup
	if volume.VolumeId.String() != volumeID {
		return nil, fmt.Errorf("the backup request names volume %s, not %s", volume.VolumeId, volumeID)
	}
	backups, err := runtime.backupVolumes(ctx, []apiclient.VolumeBackupRequest{volume}, runtime.engine.Volumes().Backup)
	if err != nil {
		return nil, err
	}
	return &apiclient.BackupVolumesResult{VolumeBackups: backups}, nil
}

func (runtime *Runtime) backupInstanceVolumes(
	ctx context.Context,
	instanceID string,
	requests []apiclient.VolumeBackupRequest,
) ([]apiclient.VolumeBackupResult, error) {
	return runtime.backupVolumes(ctx, requests, func(ctx context.Context, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
		return runtime.engine.Instances().BackupVolumes(ctx, instanceID, request)
	})
}

func (runtime *Runtime) backupVolumes(
	ctx context.Context,
	requests []apiclient.VolumeBackupRequest,
	create func(context.Context, microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error),
) ([]apiclient.VolumeBackupResult, error) {
	results := make([]apiclient.VolumeBackupResult, 0, len(requests))
	if len(requests) == 0 {
		return results, nil
	}
	items := make([]microvm.VolumeBackupItem, len(requests))
	for index, volume := range requests {
		current := workload.CurrentVolumeBackup(ctx, volume)
		items[index] = microvm.VolumeBackupItem{
			VolumeID: volume.VolumeId.String(), ArtifactID: volume.ArtifactId.String(),
			PackUpload: microvm.ObjectUpload{
				Endpoint: volume.PackUpload.Endpoint, Region: volume.PackUpload.Region,
				Bucket: volume.PackUpload.Bucket, Key: volume.PackUpload.Key,
				ContentType:            volume.PackUpload.ContentType,
				ObjectUploadCredential: uploadCredential(volume.PackUpload),
				RenewedCredential:      func() microvm.ObjectUploadCredential { return uploadCredential(current().PackUpload) },
			},
			ManifestUploadURL:        volume.ManifestUploadUrl,
			RenewedManifestUploadURL: func() string { return current().ManifestUploadUrl },
			DataKey:                  volume.DataKey,
			AttachmentGeneration:     uint64(volume.AttachmentGeneration),
			FencingToken:             volume.FencingToken.String(),
			BackupGeneration:         uint64(volume.BackupGeneration),
		}
		if volume.Base != nil {
			base := backupObjectValue(*volume.Base, workload.CurrentManifestURL(ctx, *volume.Base))
			items[index].Base = &base
		}
	}
	backups, err := create(ctx, microvm.VolumeBackupRequest{Items: items})
	if err != nil {
		return nil, err
	}
	for _, backup := range backups {
		result, err := volumeBackupResult(backup)
		if err != nil {
			return nil, err
		}
		results = append(results, result)
	}
	return results, nil
}

func volumeBackupResult(backup microvm.VolumeBackupResult) (apiclient.VolumeBackupResult, error) {
	volumeID, err := uuid.Parse(backup.VolumeID)
	if err != nil {
		return apiclient.VolumeBackupResult{}, fmt.Errorf("volume backup names volume %q: %w", backup.VolumeID, err)
	}
	artifactID, err := uuid.Parse(backup.ArtifactID)
	if err != nil {
		return apiclient.VolumeBackupResult{}, fmt.Errorf("volume %s backup names artifact %q: %w", backup.VolumeID, backup.ArtifactID, err)
	}
	referenced := make([]uuid.UUID, 0, len(backup.ReferencedArtifactIDs))
	for _, value := range backup.ReferencedArtifactIDs {
		artifact, err := uuid.Parse(value)
		if err != nil {
			return apiclient.VolumeBackupResult{}, fmt.Errorf("volume %s backup references artifact %q: %w", backup.VolumeID, value, err)
		}
		referenced = append(referenced, artifact)
	}
	return apiclient.VolumeBackupResult{
		VolumeId: volumeID, ArtifactId: artifactID,
		BackupGeneration:      int(backup.BackupGeneration),
		VolumeSizeBytes:       backup.VolumeSizeBytes,
		PackSizeBytes:         backup.PackSizeBytes,
		ManifestSizeBytes:     backup.ManifestSizeBytes,
		ChangedBytes:          backup.ChangedBytes,
		HostMounted:           &backup.HostMounted,
		ReferencedArtifactIds: referenced,
	}, nil
}

func uploadCredential(upload apiclient.ObjectStorageUpload) microvm.ObjectUploadCredential {
	return microvm.ObjectUploadCredential{
		AccessKeyID: upload.AccessKeyId, SecretAccessKey: upload.SecretAccessKey,
		SessionToken: upload.SessionToken, ExpiresAt: upload.ExpiresAt,
	}
}

func backupObjectValue(object apiclient.VolumeBackupObject, renewedURL func() string) microvm.VolumeBackupObject {
	return microvm.VolumeBackupObject{
		ArtifactID: object.ArtifactId.String(), DownloadURL: object.DownloadUrl, DataKey: object.DataKey,
		RenewedURL: renewedURL,
	}
}
