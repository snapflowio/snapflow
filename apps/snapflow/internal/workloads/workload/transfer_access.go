// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"context"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type transferAccessKey struct{}

type TransferAccess struct {
	mu          sync.RWMutex
	backups     map[string]apiclient.VolumeBackupRequest
	manifests   map[string]string
	packs       map[string]string
	renewableAt time.Time
}

func TrackTransferAccess(ctx context.Context, payload *apiclient.JobPayload) (context.Context, *TransferAccess) {
	access := &TransferAccess{
		backups:   make(map[string]apiclient.VolumeBackupRequest),
		manifests: make(map[string]string),
		packs:     make(map[string]string),
	}
	switch {
	case payload == nil:
	case payload.CreateWorkloadBackup != nil:
		access.storeBackups(payload.CreateWorkloadBackup.VolumeBackups)
	case payload.BackupVolumes != nil:
		access.storeBackups(payload.BackupVolumes.VolumeBackups)
	case payload.BackupDetachedVolume != nil:
		access.storeBackups([]apiclient.VolumeBackupRequest{payload.BackupDetachedVolume.VolumeBackup})
	case payload.RestoreVolume != nil:
		access.storeRestore(payload.RestoreVolume.Backup)
	}
	return context.WithValue(ctx, transferAccessKey{}, access), access
}

func (a *TransferAccess) RenewalDue(now time.Time) bool {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return len(a.backups)+len(a.manifests) > 0 && !now.Before(a.renewableAt)
}

func (a *TransferAccess) Renew(transfers *apiclient.JobTransfers, now time.Time) {
	if transfers == nil {
		return
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if transfers.VolumeBackups != nil {
		a.storeBackups(*transfers.VolumeBackups)
	}
	if transfers.RestoreBackup != nil {
		a.storeRestore(*transfers.RestoreBackup)
	}
	a.renewableAt = now.Add(time.Duration(transfers.RenewAfterSeconds) * time.Second)
}

func (a *TransferAccess) storeBackups(backups []apiclient.VolumeBackupRequest) {
	for _, backup := range backups {
		a.backups[backup.ArtifactId.String()] = backup
		if backup.Base != nil {
			a.manifests[backup.Base.ArtifactId.String()] = backup.Base.DownloadUrl
		}
	}
}

func (a *TransferAccess) storeRestore(backup apiclient.RestoreVolumeBackup) {
	a.manifests[backup.Manifest.ArtifactId.String()] = backup.Manifest.DownloadUrl
	for _, pack := range backup.Packs {
		a.packs[pack.ArtifactId.String()] = pack.DownloadUrl
	}
}

func CurrentVolumeBackup(ctx context.Context, request apiclient.VolumeBackupRequest) func() apiclient.VolumeBackupRequest {
	access, tracked := ctx.Value(transferAccessKey{}).(*TransferAccess)
	return func() apiclient.VolumeBackupRequest {
		if !tracked {
			return request
		}
		access.mu.RLock()
		defer access.mu.RUnlock()
		if current, found := access.backups[request.ArtifactId.String()]; found {
			return current
		}
		return request
	}
}

func CurrentManifestURL(ctx context.Context, object apiclient.VolumeBackupObject) func() string {
	return currentDownloadURL(ctx, object, func(access *TransferAccess) map[string]string { return access.manifests })
}

func CurrentPackURL(ctx context.Context, object apiclient.VolumeBackupObject) func() string {
	return currentDownloadURL(ctx, object, func(access *TransferAccess) map[string]string { return access.packs })
}

func currentDownloadURL(
	ctx context.Context,
	object apiclient.VolumeBackupObject,
	urls func(*TransferAccess) map[string]string,
) func() string {
	access, tracked := ctx.Value(transferAccessKey{}).(*TransferAccess)
	return func() string {
		if !tracked {
			return object.DownloadUrl
		}
		access.mu.RLock()
		defer access.mu.RUnlock()
		if current, found := urls(access)[object.ArtifactId.String()]; found {
			return current
		}
		return object.DownloadUrl
	}
}
