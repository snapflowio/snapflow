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
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/transfer"
)

const (
	imageFileName           = "volume.raw"
	packFileName            = "pack"
	backupReservationPrefix = "volume-backup:"
)

type Holder interface {
	HoldInstance(ctx context.Context, instanceID string, use func(instance Instance, state microvm.State) error) error
}

type backupWork struct {
	volumeID             string
	artifactID           string
	packUpload           microvm.ObjectUpload
	manifestUploadURL    string
	dataKey              string
	base                 *microvm.VolumeBackupObject
	attachmentGeneration uint64
	fencingToken         string
	backupGeneration     uint64
	volumeSizeBytes      int64
	workDir              string
	rawPath              string
}

func (m *Manager) BackUpAttached(ctx context.Context, instanceID string, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
	return m.backUp(ctx, backupReservationPrefix+instanceID, request.Items, func(work []backupWork) error {
		return m.hold.HoldInstance(ctx, instanceID, func(instance Instance, state microvm.State) error {
			return m.snapshotAttached(ctx, instance, state, work)
		})
	})
}

func (m *Manager) BackUpDetached(ctx context.Context, request microvm.VolumeBackupRequest) ([]microvm.VolumeBackupResult, error) {
	if len(request.Items) == 0 {
		return nil, errors.New("a detached volume backup needs at least one volume")
	}
	return m.backUp(ctx, backupReservationPrefix+request.Items[0].VolumeID, request.Items, func(work []backupWork) error {
		for _, item := range work {
			if err := m.snapshotDetached(ctx, item.volumeID, item.rawPath); err != nil {
				return err
			}
		}
		return nil
	})
}

func (m *Manager) backUp(
	ctx context.Context,
	reservationOwner string,
	items []microvm.VolumeBackupItem,
	snapshot func([]backupWork) error,
) (results []microvm.VolumeBackupResult, returnErr error) {
	work, err := m.prepareBackupWork(ctx, items)
	if err != nil {
		return nil, err
	}
	defer func() {
		returnErr = errors.Join(returnErr, cleanupBackupWork(work))
	}()
	reservation, err := m.reserveDisk(
		ctx,
		reservationOwner,
		admission.Footprint(0, 0, m.backupScratchGiB(work), 0),
	)
	if err != nil {
		return nil, fmt.Errorf("reserve volume backup scratch space: %w", err)
	}
	defer reservation.Finish()
	if err := snapshot(work); err != nil {
		return nil, err
	}

	remote := newBackupRemote(m.transfers)
	results = make([]microvm.VolumeBackupResult, 0, len(work))
	for _, item := range work {
		published, err := remote.publishBackup(ctx, item.publication())
		if err != nil {
			return nil, fmt.Errorf("publish volume %s backup: %w", item.volumeID, err)
		}
		results = append(results, microvm.VolumeBackupResult{
			VolumeID:         item.volumeID,
			ArtifactID:       item.artifactID,
			BackupGeneration: item.backupGeneration,
			VolumeBackupStats: microvm.VolumeBackupStats{
				PackSizeBytes:         published.PackSizeBytes,
				ManifestSizeBytes:     published.ManifestSizeBytes,
				ChangedBytes:          published.ChangedBytes,
				ReferencedArtifactIDs: published.ReferencedArtifactIDs,
			},
		})
	}
	return results, nil
}

func (item backupWork) publication() publishRequest {
	request := publishRequest{
		VolumeID: item.volumeID, ArtifactID: item.artifactID, DataKey: item.dataKey,
		PackUpload: objectUploadTarget(item.packUpload), ManifestUploadURL: item.manifestUploadURL,
		SourcePath: item.rawPath, PackPath: filepath.Join(item.workDir, packFileName),
	}
	if item.base != nil {
		base := backupObject(*item.base)
		request.Base = &base
	}
	return request
}

func backupObject(object microvm.VolumeBackupObject) Object {
	return Object{ArtifactID: object.ArtifactID, URL: object.DownloadURL, DataKey: object.DataKey}
}

func objectUploadTarget(upload microvm.ObjectUpload) transfer.UploadTarget {
	return transfer.UploadTarget{
		Endpoint: upload.Endpoint, Region: upload.Region, Bucket: upload.Bucket, Key: upload.Key,
		ContentType: upload.ContentType, AccessKeyID: upload.AccessKeyID,
		SecretAccessKey: upload.SecretAccessKey, SessionToken: upload.SessionToken, ExpiresAt: upload.ExpiresAt,
	}
}

func (m *Manager) backupScratchGiB(work []backupWork) int64 {
	copiesRawImages := !m.cloneAvailable
	var scratchBytes int64
	for _, item := range work {
		scratchBytes += packSizeLimit(item.volumeSizeBytes) + manifestSizeLimit(item.volumeSizeBytes)
		if copiesRawImages {
			scratchBytes += item.volumeSizeBytes
		}
	}
	return admission.DiskGiB(scratchBytes)
}

func (m *Manager) prepareBackupWork(ctx context.Context, items []microvm.VolumeBackupItem) ([]backupWork, error) {
	seenVolumes := make(map[string]struct{}, len(items))
	seenArtifacts := make(map[string]struct{}, len(items))
	work := make([]backupWork, 0, len(items))
	for _, item := range items {
		if _, exists := seenVolumes[item.VolumeID]; exists {
			return nil, errors.Join(
				fmt.Errorf("volume %s appears more than once in backup set", item.VolumeID),
				cleanupBackupWork(work),
			)
		}
		if _, exists := seenArtifacts[item.ArtifactID]; exists {
			return nil, errors.Join(
				fmt.Errorf("artifact %s appears more than once in backup set", item.ArtifactID),
				cleanupBackupWork(work),
			)
		}
		seenVolumes[item.VolumeID] = struct{}{}
		seenArtifacts[item.ArtifactID] = struct{}{}
		volume, err := m.get(ctx, item.VolumeID)
		if err != nil {
			return nil, errors.Join(
				fmt.Errorf("read volume %s for backup: %w", item.VolumeID, err),
				cleanupBackupWork(work),
			)
		}
		workDir := m.paths.SystemVolumeBackup(item.ArtifactID)
		if err := os.RemoveAll(workDir); err != nil {
			return nil, errors.Join(
				fmt.Errorf("clear volume backup workspace: %w", err),
				cleanupBackupWork(work),
			)
		}
		if err := os.MkdirAll(workDir, fileio.PrivateDirectory); err != nil {
			return nil, errors.Join(
				fmt.Errorf("create volume backup workspace: %w", err),
				cleanupBackupWork(work),
			)
		}
		work = append(work, backupWork{
			volumeID: item.VolumeID, artifactID: item.ArtifactID,
			packUpload: item.PackUpload, manifestUploadURL: item.ManifestUploadURL,
			dataKey: item.DataKey, base: item.Base,
			attachmentGeneration: item.AttachmentGeneration,
			fencingToken:         item.FencingToken,
			backupGeneration:     item.BackupGeneration,
			volumeSizeBytes:      volume.SizeGiB * units.GiB,
			workDir:              workDir, rawPath: filepath.Join(workDir, imageFileName),
		})
	}
	return work, nil
}

func (m *Manager) snapshotAttached(ctx context.Context, instance Instance, state microvm.State, work []backupWork) error {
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

func (m *Manager) snapshotFrozen(ctx context.Context, instance Instance, work []backupWork) (returnErr error) {
	frozenCtx, thawFrozen, err := m.freeze(ctx, instance, backupMountPaths(instance.Attachments, work))
	if err != nil {
		return err
	}
	defer func() {
		if thawErr := thawFrozen(); thawErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("thaw guest volumes after backup snapshot: %w", thawErr))
		}
	}()
	return m.snapshotVolumes(frozenCtx, work)
}

func (m *Manager) snapshotVolumes(ctx context.Context, work []backupWork) error {
	for _, item := range work {
		if err := m.snapshot(ctx, item.volumeID, item.rawPath); err != nil {
			return fmt.Errorf("snapshot volume %s: %w", item.volumeID, err)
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

func (m *Manager) verifyFences(ctx context.Context, instance Instance, work []backupWork) error {
	for _, item := range work {
		volume, err := m.get(ctx, item.volumeID)
		if err != nil {
			return fmt.Errorf("read volume %s for backup: %w", item.volumeID, err)
		}
		if volume.Attachment == nil ||
			volume.Attachment.InstanceID != instance.ID ||
			volume.Attachment.Generation != item.attachmentGeneration ||
			volume.Attachment.FencingToken != item.fencingToken ||
			!ownsVolume(instance.Attachments, item.volumeID, item.fencingToken, item.attachmentGeneration) {
			return fmt.Errorf("volume %s attachment fence does not match instance metadata", item.volumeID)
		}
	}
	return nil
}

func backupMountPaths(attachments []MountedVolume, work []backupWork) []string {
	selected := make(map[string]struct{}, len(work))
	for _, item := range work {
		selected[item.volumeID] = struct{}{}
	}
	return selectedWritableMountPaths(attachments, func(volumeID string) bool {
		_, backedUp := selected[volumeID]
		return backedUp
	})
}

func cleanupBackupWork(work []backupWork) error {
	var cleanupErrors []error
	for _, item := range work {
		if err := os.RemoveAll(item.workDir); err != nil {
			cleanupErrors = append(cleanupErrors, fmt.Errorf("remove volume backup workspace %s: %w", item.artifactID, err))
		}
	}
	return errors.Join(cleanupErrors...)
}
