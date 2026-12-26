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
	"path"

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
			ID: request.ID, SizeGiB: request.SizeGiB,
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

func validateMountPath(value string) error {
	if !path.IsAbs(value) || path.Clean(value) != value || value == "/" {
		return errors.New("volume mount path must be a clean absolute non-root path")
	}
	return nil
}

func validateSubpath(value string) error {
	if value != "" && !microvm.IsCleanRelativePath(path.Clean(value)) {
		return errors.New("volume subpath must be a non-empty relative path inside the volume")
	}
	return nil
}
