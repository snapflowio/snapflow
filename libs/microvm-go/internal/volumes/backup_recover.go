// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package volumes

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/volumes/backup"
)

const (
	restoreReservationPrefix     = "volume-restore:"
	restoreMetadataBytes         = 256 * units.MiB
	restoredBytesPerMetadataByte = 32
)

func (m *Manager) RestoreBackup(ctx context.Context, volumeID string, request microvm.RestoreVolumeRequest) (returnErr error) {
	volume, err := m.get(ctx, volumeID)
	if err != nil {
		return err
	}
	remote := backup.NewRemote(m.transfers, m.features.HostMountedDisks)
	manifest, err := remote.FetchManifest(ctx, backup.ObjectOf(request.Manifest), volumeID, request.ExpectedVolumeSizeBytes)
	if err != nil {
		return fmt.Errorf("read volume backup %s: %w", request.Manifest.ArtifactID, err)
	}
	if m.features.HostMountedDisks && !manifest.HostMounted {
		return microvm.Errorf(
			microvm.CodeUnsupported, operationRestoreBackup,
			"this machine runs containers with gVisor and only takes volumes it wrote itself; pick a machine that runs virtual machines",
		)
	}
	scratchBytes := restoreScratchBytes(manifest, volume.SizeGiB*units.GiB)
	reservation, err := m.reserveDisk(
		ctx,
		restoreReservationPrefix+request.Manifest.ArtifactID,
		admission.Footprint(0, 0, admission.DiskGiB(scratchBytes), 0),
	)
	if err != nil {
		return fmt.Errorf("reserve volume restore scratch space: %w", err)
	}
	defer reservation.Finish()
	workDir, err := m.createBackupWorkspace(request.Manifest.ArtifactID)
	if err != nil {
		return err
	}
	defer func() {
		if cleanupErr := os.RemoveAll(workDir); cleanupErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("remove volume restore workspace: %w", cleanupErr))
		}
	}()
	rawPath, err := m.recoverImage(ctx, remote, manifest, workDir, request)
	if err != nil {
		return err
	}
	return m.restore(ctx, volumeID, restoreRequest{
		Source: rawPath, InstanceID: request.InstanceID,
		Generation: request.Generation, FencingToken: request.FencingToken,
	})
}

func restoreScratchBytes(manifest backup.Manifest, volumeSizeBytes int64) int64 {
	restoredBytes := max(volumeSizeBytes, manifest.VolumeSizeBytes)
	metadataBytes := restoreMetadataBytes + restoredBytes/restoredBytesPerMetadataByte
	return min(restoredBytes, manifest.DataBytes()+metadataBytes)
}

func (m *Manager) recoverImage(ctx context.Context, remote backup.Remote, manifest backup.Manifest, workDir string, request microvm.RestoreVolumeRequest) (string, error) {
	packs := make([]backup.Object, 0, len(request.Packs))
	for _, pack := range request.Packs {
		packs = append(packs, backup.ObjectOf(pack))
	}
	rawPath := filepath.Join(workDir, imageFileName)
	if err := remote.RestoreBackup(ctx, backup.RestoreObjects{
		VolumeID:                manifest.VolumeID,
		Manifest:                manifest,
		Packs:                   packs,
		ExpectedVolumeSizeBytes: request.ExpectedVolumeSizeBytes,
		DestinationPath:         rawPath,
	}); err != nil {
		return "", fmt.Errorf("recover volume backup %s: %w", request.Manifest.ArtifactID, err)
	}
	if err := m.filesystems.Repair(ctx, rawPath); err != nil {
		return "", fmt.Errorf("validate recovered volume filesystem: %w", err)
	}
	return rawPath, nil
}
