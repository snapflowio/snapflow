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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	restoreScratchCopies     = 2
	restoreReservationPrefix = "volume-restore:"
)

func (m *Manager) RestoreBackup(ctx context.Context, volumeID string, request microvm.RestoreVolumeRequest) (returnErr error) {
	reservation, err := m.reserveDisk(
		ctx,
		restoreReservationPrefix+request.Manifest.ArtifactID,
		admission.Footprint(0, 0, admission.DiskGiB(restoreScratchCopies*request.ExpectedVolumeSizeBytes), 0),
	)
	if err != nil {
		return fmt.Errorf("reserve volume restore scratch space: %w", err)
	}
	defer reservation.Finish()
	workDir := m.paths.SystemVolumeBackup(request.Manifest.ArtifactID)
	if err := os.RemoveAll(workDir); err != nil {
		return fmt.Errorf("clear volume restore workspace: %w", err)
	}
	if err := os.MkdirAll(workDir, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create volume restore workspace: %w", err)
	}
	defer func() {
		if cleanupErr := os.RemoveAll(workDir); cleanupErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("remove volume restore workspace: %w", cleanupErr))
		}
	}()
	rawPath, err := m.recoverImage(ctx, volumeID, workDir, request)
	if err != nil {
		return err
	}
	return m.restore(ctx, volumeID, restoreRequest{
		Source: rawPath, InstanceID: request.InstanceID,
		Generation: request.Generation, FencingToken: request.FencingToken,
	})
}

func (m *Manager) recoverImage(ctx context.Context, volumeID, workDir string, request microvm.RestoreVolumeRequest) (string, error) {
	packs := make([]Object, 0, len(request.Packs))
	for _, pack := range request.Packs {
		packs = append(packs, backupObject(pack))
	}
	rawPath := filepath.Join(workDir, imageFileName)
	if err := newBackupRemote(m.transfers).restoreBackup(ctx, restoreObjects{
		VolumeID:                volumeID,
		Manifest:                backupObject(request.Manifest),
		Packs:                   packs,
		ExpectedVolumeSizeBytes: request.ExpectedVolumeSizeBytes,
		DestinationPath:         rawPath,
	}); err != nil {
		return "", fmt.Errorf("recover volume backup %s: %w", request.Manifest.ArtifactID, err)
	}
	if err := m.filesystems.repair(ctx, rawPath); err != nil {
		return "", fmt.Errorf("validate recovered volume filesystem: %w", err)
	}
	return rawPath, nil
}
