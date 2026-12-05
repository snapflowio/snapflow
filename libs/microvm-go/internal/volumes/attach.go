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
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go"
)

const maxAttachmentsPerInstance = 16

func (m *Manager) AttachAll(ctx context.Context, instanceID string, requested []microvm.VolumeAttachment) ([]MountedVolume, error) {
	if len(requested) > maxAttachmentsPerInstance {
		return nil, fmt.Errorf("an instance can attach at most %d persistent volumes", maxAttachmentsPerInstance)
	}
	seenVolumes := make(map[string]struct{}, len(requested))
	seenPaths := make(map[string]struct{}, len(requested))
	attached := make([]MountedVolume, 0, len(requested))
	for _, request := range requested {
		if _, exists := seenVolumes[request.ID]; exists {
			return attached, fmt.Errorf("volume %s is attached more than once", request.ID)
		}
		if _, exists := seenPaths[request.MountPath]; exists {
			return attached, fmt.Errorf("volume mount path %s is duplicated", request.MountPath)
		}
		seenVolumes[request.ID] = struct{}{}
		seenPaths[request.MountPath] = struct{}{}

		ensured, err := m.Ensure(ctx, microvm.EnsureVolumeRequest{
			ID: request.ID, Name: request.Name, SizeGiB: request.SizeGiB,
			Filesystem: request.Filesystem,
		})
		if err != nil {
			return attached, fmt.Errorf("ensure volume %s: %w", request.ID, err)
		}
		mounted, err := m.attach(ctx, ensured.ID, attachRequest{
			InstanceID: instanceID, MountPath: request.MountPath, Subpath: request.Subpath,
			ReadOnly: request.ReadOnly, Generation: request.Generation,
			FencingToken: request.FencingToken,
		})
		if err != nil {
			return attached, fmt.Errorf("attach volume %s: %w", request.ID, err)
		}
		attached = append(attached, mounted)
		if request.Restore != nil {
			restore := *request.Restore
			restore.InstanceID = instanceID
			restore.Generation = request.Generation
			restore.FencingToken = request.FencingToken
			if err := m.RestoreBackup(ctx, request.ID, restore); err != nil {
				return attached, fmt.Errorf("restore volume %s before instance boot: %w", request.ID, err)
			}
		}
	}
	return attached, nil
}

func (m *Manager) DetachAll(ctx context.Context, instanceID string, attachments []MountedVolume) error {
	var detachErrors []error
	for _, volume := range attachments {
		if err := m.detach(ctx, volume.VolumeID, instanceID, volume.FencingToken); err != nil && !errors.Is(err, microvm.ErrNotFound) {
			detachErrors = append(detachErrors, fmt.Errorf("detach volume %s: %w", volume.VolumeID, err))
		}
	}
	return errors.Join(detachErrors...)
}

func (m *Manager) Reconcile(
	ctx context.Context,
	attachments map[string][]MountedVolume,
	quarantined map[string]struct{},
) error {
	localVolumes, err := m.List(ctx)
	if err != nil {
		return fmt.Errorf("list local volumes: %w", err)
	}
	localByID := make(map[string]Volume, len(localVolumes))
	var reconcileErrors []error
	for _, volume := range localVolumes {
		localByID[volume.ID] = volume
		if err := m.reconcileLocal(ctx, volume, attachments, quarantined); err != nil {
			reconcileErrors = append(reconcileErrors, err)
		}
	}
	for instanceID, mounted := range attachments {
		reconcileErrors = append(reconcileErrors, attachmentErrors(instanceID, mounted, localByID)...)
	}
	return errors.Join(reconcileErrors...)
}

func (m *Manager) reconcileLocal(
	ctx context.Context,
	volume Volume,
	attachments map[string][]MountedVolume,
	quarantined map[string]struct{},
) error {
	if volume.Attachment == nil {
		return nil
	}
	if _, held := quarantined[volume.Attachment.InstanceID]; held {
		return nil
	}
	mounted, exists := attachments[volume.Attachment.InstanceID]
	if !exists {
		if err := m.detach(ctx, volume.ID, volume.Attachment.InstanceID, volume.Attachment.FencingToken); err != nil {
			return fmt.Errorf("detach orphaned volume %s: %w", volume.ID, err)
		}
		return nil
	}
	if !ownsVolume(mounted, volume.ID, volume.Attachment.FencingToken, volume.Attachment.Generation) {
		return fmt.Errorf(
			"volume %s attachment does not match durable instance %s metadata",
			volume.ID,
			volume.Attachment.InstanceID,
		)
	}
	return nil
}

func attachmentErrors(instanceID string, mounted []MountedVolume, localByID map[string]Volume) []error {
	var errs []error
	for _, attachment := range mounted {
		volume, exists := localByID[attachment.VolumeID]
		if !exists {
			errs = append(errs, fmt.Errorf("instance %s references missing volume %s", instanceID, attachment.VolumeID))
			continue
		}
		if volume.Attachment == nil || volume.Attachment.InstanceID != instanceID || volume.Attachment.FencingToken != attachment.FencingToken || volume.Attachment.Generation != attachment.Generation {
			errs = append(errs, fmt.Errorf("instance %s volume %s has an inconsistent attachment fence", instanceID, attachment.VolumeID))
		}
	}
	return errs
}

func ownsVolume(mounted []MountedVolume, volumeID, fencingToken string, generation uint64) bool {
	for _, attachment := range mounted {
		if attachment.VolumeID == volumeID && attachment.FencingToken == fencingToken && attachment.Generation == generation {
			return true
		}
	}
	return false
}

func validateMountPath(value string) error {
	for _, component := range strings.Split(filepath.ToSlash(value), "/") {
		if component == ".." {
			return errors.New("volume mount path cannot contain path traversal")
		}
	}
	clean := filepath.Clean(value)
	if !filepath.IsAbs(clean) || clean == string(filepath.Separator) {
		return errors.New("volume mount path must be an absolute non-root path")
	}
	return nil
}

func validateSubpath(value string) error {
	if value == "" {
		return nil
	}
	normalized := filepath.ToSlash(value)
	for _, component := range strings.Split(normalized, "/") {
		if component == ".." {
			return errors.New("volume subpath cannot contain path traversal")
		}
	}
	clean := filepath.Clean(value)
	if filepath.IsAbs(clean) || clean == "." {
		return errors.New("volume subpath must be a non-empty relative path")
	}
	return nil
}
