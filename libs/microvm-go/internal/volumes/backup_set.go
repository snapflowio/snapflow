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
	"time"

	"github.com/docker/go-units"
	"github.com/google/uuid"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/volumes/backup"
)

const (
	imageFileName           = "volume.raw"
	captureFileName         = "capture.raw"
	backupReservationPrefix = "volume-backup:"
)

type Holder interface {
	HoldInstance(ctx context.Context, instanceID string, use func(instance Instance, state microvm.State) error) error
}

func (m *Manager) BackUpAttached(ctx context.Context, instanceID string, request microvm.VolumeBackupRequest) (results []microvm.VolumeBackupResult, returnErr error) {
	work, remote, err := m.prepareBackup(ctx, request.Items)
	if err != nil {
		return nil, err
	}
	var reservation *admission.Reservation
	defer func() {
		returnErr = errors.Join(returnErr, removeCaptureWorkspaces(work))
		reservation.Finish()
	}()
	if err := m.createCaptureWorkspaces(work); err != nil {
		return nil, err
	}
	reservation, err = m.captureVolumes(ctx, backupReservationPrefix+instanceID, work, func() error {
		return m.hold.HoldInstance(ctx, instanceID, func(instance Instance, state microvm.State) error {
			return m.snapshotAttached(ctx, instance, state, work)
		})
	})
	if err != nil {
		return nil, err
	}
	return publishAll(work, func(item *backup.Work) (backup.Published, error) { return remote.PublishBackup(ctx, item) })
}

func (m *Manager) BackUpDetached(ctx context.Context, request microvm.VolumeBackupRequest) (results []microvm.VolumeBackupResult, returnErr error) {
	if len(request.Items) == 0 {
		return nil, errors.New("a detached volume backup needs at least one volume")
	}
	work, remote, err := m.prepareBackup(ctx, request.Items)
	if err != nil {
		return nil, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, removeCaptureWorkspaces(work))
	}()
	if err := m.createCaptureWorkspaces(work); err != nil {
		return nil, err
	}
	return publishAll(work, func(item *backup.Work) (backup.Published, error) { return m.publishDetached(ctx, remote, item) })
}

func (m *Manager) prepareBackup(ctx context.Context, items []microvm.VolumeBackupItem) ([]*backup.Work, backup.Remote, error) {
	work, err := m.newBackupWork(ctx, items)
	if err != nil {
		return nil, backup.Remote{}, err
	}
	remote := backup.NewRemote(m.transfers, m.features.HostMountedDisks)
	return work, remote, remote.LoadBases(ctx, work)
}

func (m *Manager) publishDetached(ctx context.Context, remote backup.Remote, item *backup.Work) (published backup.Published, err error) {
	err = m.lock(item.VolumeID).readUntilNeeded(ctx, func(ctx context.Context) error {
		volume, err := m.load(item.VolumeID)
		if err != nil {
			return err
		}
		if volume.Attachment != nil {
			return ErrInUse
		}
		item.VolumeSizeBytes = volume.SizeGiB * units.GiB
		item.SourcePath = m.paths.VolumeData(item.VolumeID)
		published, err = remote.PublishBackup(ctx, item)
		return err
	})
	return published, err
}

func publishAll(work []*backup.Work, publish func(*backup.Work) (backup.Published, error)) ([]microvm.VolumeBackupResult, error) {
	results := make([]microvm.VolumeBackupResult, 0, len(work))
	for _, item := range work {
		published, err := publish(item)
		if err != nil {
			return nil, fmt.Errorf("publish volume %s backup: %w", item.VolumeID, err)
		}
		results = append(results, microvm.VolumeBackupResult{
			VolumeID:         item.VolumeID,
			ArtifactID:       item.ArtifactID,
			BackupGeneration: item.BackupGeneration,
			VolumeBackupStats: microvm.VolumeBackupStats{
				VolumeSizeBytes:       published.VolumeSizeBytes,
				PackSizeBytes:         published.PackSizeBytes,
				ManifestSizeBytes:     published.ManifestSizeBytes,
				ChangedBytes:          published.ChangedBytes,
				HostMounted:           published.HostMounted,
				ReferencedArtifactIDs: published.ReferencedArtifactIDs,
			},
		})
	}
	return results, nil
}

func (m *Manager) newBackupWork(ctx context.Context, items []microvm.VolumeBackupItem) ([]*backup.Work, error) {
	seenVolumes := make(map[string]struct{}, len(items))
	seenArtifacts := make(map[string]struct{}, len(items))
	work := make([]*backup.Work, 0, len(items))
	for _, item := range items {
		if _, exists := seenVolumes[item.VolumeID]; exists {
			return nil, fmt.Errorf("volume %s appears more than once in backup set", item.VolumeID)
		}
		if _, exists := seenArtifacts[item.ArtifactID]; exists {
			return nil, fmt.Errorf("artifact %s appears more than once in backup set", item.ArtifactID)
		}
		seenVolumes[item.VolumeID] = struct{}{}
		seenArtifacts[item.ArtifactID] = struct{}{}
		volume, err := m.get(ctx, item.VolumeID)
		if err != nil {
			return nil, fmt.Errorf("read volume %s for backup: %w", item.VolumeID, err)
		}
		work = append(work, &backup.Work{
			VolumeID: item.VolumeID, ArtifactID: item.ArtifactID,
			PackUpload: item.PackUpload, ManifestUploadURL: item.CurrentManifestUploadURL,
			DataKey: item.DataKey, Base: item.Base,
			AttachmentGeneration: item.AttachmentGeneration,
			FencingToken:         item.FencingToken,
			BackupGeneration:     item.BackupGeneration,
			VolumeSizeBytes:      volume.SizeGiB * units.GiB,
		})
	}
	return work, nil
}

func (m *Manager) createCaptureWorkspaces(work []*backup.Work) error {
	for _, item := range work {
		workDir, err := m.createBackupWorkspace(item.ArtifactID)
		if err != nil {
			return err
		}
		item.WorkDir, item.SourcePath = workDir, filepath.Join(workDir, captureFileName)
	}
	return nil
}

func (m *Manager) createBackupWorkspace(artifactID string) (string, error) {
	if err := uuid.Validate(artifactID); err != nil {
		return "", fmt.Errorf("invalid backup artifact id %q: %w", artifactID, err)
	}
	workDir := m.paths.SystemVolumeBackup(artifactID)
	if err := os.RemoveAll(workDir); err != nil {
		return "", fmt.Errorf("clear volume backup workspace: %w", err)
	}
	if err := os.MkdirAll(workDir, fileio.PrivateDirectory); err != nil {
		return "", fmt.Errorf("create volume backup workspace: %w", err)
	}
	return workDir, nil
}

func (m *Manager) snapshotAttached(ctx context.Context, instance Instance, state microvm.State, work []*backup.Work) error {
	running := state == microvm.StateStarted
	if !running && !backupState(state) {
		return microvm.Errorf(
			microvm.CodeInvalidState,
			operationBackUp,
			"instance is changing state and cannot be backed up",
		)
	}
	if err := m.verifyFences(ctx, instance, work); err != nil {
		return err
	}
	if !running {
		return m.snapshotVolumes(ctx, work)
	}
	return instance.VM.WithWorkloadSaved(ctx, operationBackUp, func() error {
		return m.snapshotFrozen(ctx, instance, work)
	})
}

func (m *Manager) snapshotFrozen(ctx context.Context, instance Instance, work []*backup.Work) (returnErr error) {
	frozenAt := time.Now()
	frozenCtx, thawFrozen, err := m.freeze(ctx, instance, backupMountPaths(instance.Attachments, work))
	if err != nil {
		return err
	}
	defer func() {
		if thawErr := thawFrozen(); thawErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("thaw guest volumes after backup snapshot: %w", thawErr))
		}
		m.logger.InfoContext(ctx, "volume backup paused guest writes", "instance_id", instance.ID,
			"paused", time.Since(frozenAt), "volumes", len(work), "copy_on_write", m.cloneAvailable)
	}()
	return m.snapshotVolumes(frozenCtx, work)
}

func (m *Manager) snapshotVolumes(ctx context.Context, work []*backup.Work) error {
	for _, item := range work {
		if err := m.captureAttached(ctx, item); err != nil {
			return err
		}
	}
	return nil
}

func backupState(state microvm.State) bool {
	switch state {
	case microvm.StatePaused, microvm.StateStopped, microvm.StateStandby, microvm.StateError:
		return true
	default:
		return false
	}
}

func (m *Manager) verifyFences(ctx context.Context, instance Instance, work []*backup.Work) error {
	for _, item := range work {
		volume, err := m.get(ctx, item.VolumeID)
		if err != nil {
			return fmt.Errorf("read volume %s for backup: %w", item.VolumeID, err)
		}
		if !volume.attachedTo(instance.ID, instance.Attachments) ||
			volume.Attachment.Generation != item.AttachmentGeneration ||
			volume.Attachment.FencingToken != item.FencingToken {
			return fmt.Errorf("volume %s attachment fence does not match instance metadata", item.VolumeID)
		}
	}
	return nil
}

func backupMountPaths(attachments []MountedVolume, work []*backup.Work) []string {
	selected := make(map[string]struct{}, len(work))
	for _, item := range work {
		selected[item.VolumeID] = struct{}{}
	}
	return selectedWritableMountPaths(attachments, func(volumeID string) bool {
		_, backedUp := selected[volumeID]
		return backedUp
	})
}

func removeCaptureWorkspaces(work []*backup.Work) error {
	var cleanupErrors []error
	for _, item := range work {
		if err := os.RemoveAll(item.WorkDir); err != nil {
			cleanupErrors = append(cleanupErrors, fmt.Errorf("remove volume backup workspace %s: %w", item.ArtifactID, err))
		}
	}
	return errors.Join(cleanupErrors...)
}
