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
	"github.com/snapflowio/microvm-go/internal/transfer"
)

const (
	imageFileName           = "volume.raw"
	captureFileName         = "capture.raw"
	backupReservationPrefix = "volume-backup:"
)

type Holder interface {
	HoldInstance(ctx context.Context, instanceID string, use func(instance Instance, state microvm.State) error) error
}

type backupWork struct {
	volumeID             string
	artifactID           string
	packUpload           microvm.ObjectUpload
	manifestUploadURL    func() string
	dataKey              string
	base                 *microvm.VolumeBackupObject
	attachmentGeneration uint64
	fencingToken         string
	backupGeneration     uint64
	volumeSizeBytes      int64
	workDir              string
	sourcePath           string
	baseEntries          map[int64]BackupEntry
	scratchLimitBytes    int64
	changes              *volumeChanges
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
	return publishAll(work, func(item *backupWork) (Published, error) { return remote.publishBackup(ctx, item) })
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
	return publishAll(work, func(item *backupWork) (Published, error) { return m.publishDetached(ctx, remote, item) })
}

func (m *Manager) prepareBackup(ctx context.Context, items []microvm.VolumeBackupItem) ([]*backupWork, backupRemote, error) {
	work, err := m.newBackupWork(ctx, items)
	if err != nil {
		return nil, backupRemote{}, err
	}
	remote := newBackupRemote(m.transfers, m.features.HostMountedDisks)
	return work, remote, remote.loadBases(ctx, work)
}

func (m *Manager) publishDetached(ctx context.Context, remote backupRemote, item *backupWork) (published Published, err error) {
	err = m.lock(item.volumeID).readUntilNeeded(ctx, func(ctx context.Context) error {
		volume, err := m.load(item.volumeID)
		if err != nil {
			return err
		}
		if volume.Attachment != nil {
			return ErrInUse
		}
		item.volumeSizeBytes = volume.SizeGiB * units.GiB
		item.sourcePath = m.paths.VolumeData(item.volumeID)
		published, err = remote.publishBackup(ctx, item)
		return err
	})
	return published, err
}

func publishAll(work []*backupWork, publish func(*backupWork) (Published, error)) ([]microvm.VolumeBackupResult, error) {
	results := make([]microvm.VolumeBackupResult, 0, len(work))
	for _, item := range work {
		published, err := publish(item)
		if err != nil {
			return nil, fmt.Errorf("publish volume %s backup: %w", item.volumeID, err)
		}
		results = append(results, microvm.VolumeBackupResult{
			VolumeID:         item.volumeID,
			ArtifactID:       item.artifactID,
			BackupGeneration: item.backupGeneration,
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

func backupObject(object microvm.VolumeBackupObject) Object {
	return Object{ArtifactID: object.ArtifactID, URL: object.CurrentURL, DataKey: object.DataKey}
}

func objectUploadTarget(upload microvm.ObjectUpload) transfer.UploadTarget {
	return transfer.UploadTarget{
		Endpoint: upload.Endpoint, Region: upload.Region, Bucket: upload.Bucket, Key: upload.Key,
		ContentType: upload.ContentType,
		Credential: func() transfer.UploadCredential {
			credential := upload.CurrentCredential()
			return transfer.UploadCredential{
				AccessKeyID: credential.AccessKeyID, SecretAccessKey: credential.SecretAccessKey,
				SessionToken: credential.SessionToken, ExpiresAt: credential.ExpiresAt,
			}
		},
	}
}

func (m *Manager) newBackupWork(ctx context.Context, items []microvm.VolumeBackupItem) ([]*backupWork, error) {
	seenVolumes := make(map[string]struct{}, len(items))
	seenArtifacts := make(map[string]struct{}, len(items))
	work := make([]*backupWork, 0, len(items))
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
		work = append(work, &backupWork{
			volumeID: item.VolumeID, artifactID: item.ArtifactID,
			packUpload: item.PackUpload, manifestUploadURL: item.CurrentManifestUploadURL,
			dataKey: item.DataKey, base: item.Base,
			attachmentGeneration: item.AttachmentGeneration,
			fencingToken:         item.FencingToken,
			backupGeneration:     item.BackupGeneration,
			volumeSizeBytes:      volume.SizeGiB * units.GiB,
		})
	}
	return work, nil
}

func (m *Manager) createCaptureWorkspaces(work []*backupWork) error {
	for _, item := range work {
		workDir, err := m.createBackupWorkspace(item.artifactID)
		if err != nil {
			return err
		}
		item.workDir, item.sourcePath = workDir, filepath.Join(workDir, captureFileName)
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

func (m *Manager) snapshotAttached(ctx context.Context, instance Instance, state microvm.State, work []*backupWork) error {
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

func (m *Manager) snapshotFrozen(ctx context.Context, instance Instance, work []*backupWork) (returnErr error) {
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

func (m *Manager) snapshotVolumes(ctx context.Context, work []*backupWork) error {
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

func (m *Manager) verifyFences(ctx context.Context, instance Instance, work []*backupWork) error {
	for _, item := range work {
		volume, err := m.get(ctx, item.volumeID)
		if err != nil {
			return fmt.Errorf("read volume %s for backup: %w", item.volumeID, err)
		}
		if !volume.attachedTo(instance.ID, instance.Attachments) ||
			volume.Attachment.Generation != item.attachmentGeneration ||
			volume.Attachment.FencingToken != item.fencingToken {
			return fmt.Errorf("volume %s attachment fence does not match instance metadata", item.volumeID)
		}
	}
	return nil
}

func backupMountPaths(attachments []MountedVolume, work []*backupWork) []string {
	selected := make(map[string]struct{}, len(work))
	for _, item := range work {
		selected[item.volumeID] = struct{}{}
	}
	return selectedWritableMountPaths(attachments, func(volumeID string) bool {
		_, backedUp := selected[volumeID]
		return backedUp
	})
}

func removeCaptureWorkspaces(work []*backupWork) error {
	var cleanupErrors []error
	for _, item := range work {
		if err := os.RemoveAll(item.workDir); err != nil {
			cleanupErrors = append(cleanupErrors, fmt.Errorf("remove volume backup workspace %s: %w", item.artifactID, err))
		}
	}
	return errors.Join(cleanupErrors...)
}
