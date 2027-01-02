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
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

const operationVerifyVolumes = "verify instance volumes"

func (m *Manager) Reconcile(
	ctx context.Context,
	attachments map[string][]MountedVolume,
	quarantined map[string]struct{},
) (map[string]error, error) {
	stored, err := m.readAll(ctx)
	if err != nil {
		return nil, fmt.Errorf("list local volumes: %w", err)
	}
	m.warnUnreadable(ctx, stored)
	failed := make(map[string]error)
	for _, volume := range stored.volumes {
		if err := blockstore.RemoveInterruptedStaging(m.paths.VolumeData(volume.ID)); err != nil {
			m.logger.WarnContext(ctx, "could not remove the staging data of an interrupted volume operation", "volume_id", volume.ID, "error", err)
		}
		if volume.Attachment == nil {
			continue
		}
		if err := m.reconcileAttachment(ctx, volume, attachments, quarantined); err != nil {
			failed[volume.Attachment.InstanceID] = errors.Join(failed[volume.Attachment.InstanceID], err)
		}
	}
	for instanceID, mounted := range attachments {
		if err := m.VerifyAttached(ctx, instanceID, mounted); err != nil {
			failed[instanceID] = errors.Join(failed[instanceID], err)
		}
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(quarantined) == 0 {
		if err := m.removeUncommitted(attachments); err != nil {
			m.logger.WarnContext(ctx, "could not remove volumes whose creation was interrupted", "error", err)
		}
	}
	return failed, nil
}

func (m *Manager) VerifyAttached(ctx context.Context, instanceID string, mounted []MountedVolume) error {
	var failures []error
	for _, attachment := range mounted {
		volume, err := m.get(ctx, attachment.VolumeID)
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if err != nil {
			failures = append(failures, microvm.Errorf(microvm.CodeInvalidState, operationVerifyVolumes, "volume %s cannot be used: %s", attachment.VolumeID, err.Error()))
			continue
		}
		if !volume.attachedAs(instanceID, attachment) {
			failures = append(failures, microvm.Errorf(microvm.CodeInvalidState, operationVerifyVolumes, "volume %s is not attached to instance %s", attachment.VolumeID, instanceID))
		}
	}
	return errors.Join(failures...)
}

func (m *Manager) reconcileAttachment(
	ctx context.Context,
	volume Volume,
	attachments map[string][]MountedVolume,
	quarantined map[string]struct{},
) error {
	instanceID := volume.Attachment.InstanceID
	if _, held := quarantined[instanceID]; held {
		return nil
	}
	mounted, exists := attachments[instanceID]
	if !exists {
		if err := m.detach(ctx, volume.ID, instanceID, volume.Attachment.FencingToken); err != nil {
			return fmt.Errorf("detach orphaned volume %s: %w", volume.ID, err)
		}
		return nil
	}
	if !volume.attachedTo(instanceID, mounted) {
		return fmt.Errorf("volume %s attachment does not match durable instance %s metadata", volume.ID, instanceID)
	}
	return nil
}

func (v Volume) attachedTo(instanceID string, mounted []MountedVolume) bool {
	return slices.ContainsFunc(mounted, func(attachment MountedVolume) bool { return v.attachedAs(instanceID, attachment) })
}

func (v Volume) attachedAs(instanceID string, mounted MountedVolume) bool {
	return v.ID == mounted.VolumeID && v.Attachment != nil &&
		v.Attachment.InstanceID == instanceID &&
		v.Attachment.FencingToken == mounted.FencingToken &&
		v.Attachment.Generation == mounted.Generation
}

func (m *Manager) removeUncommitted(attachments map[string][]MountedVolume) error {
	referenced := make(map[string]struct{})
	for _, mounted := range attachments {
		for _, attachment := range mounted {
			referenced[attachment.VolumeID] = struct{}{}
		}
	}
	ids, err := directoryIDs(m.paths)
	if err != nil {
		return err
	}
	var removeErrors []error
	for _, id := range ids {
		if _, used := referenced[id]; used {
			continue
		}
		if _, err := os.Stat(m.paths.VolumeMetadata(id)); !errors.Is(err, os.ErrNotExist) {
			continue
		}
		removeErrors = append(removeErrors, fileio.RemoveAll(m.paths.VolumeDir(id), "interrupted volume "+id))
	}
	return errors.Join(removeErrors...)
}
