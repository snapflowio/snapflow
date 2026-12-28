// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const unlistedVolumeClockSkew = 10 * time.Minute

func (manager *Manager) removeUnlistedVolumes(ctx context.Context, now time.Time) {
	current := manager.current.Load()
	if current == nil || !now.Before(current.ExpiresAt) {
		return
	}
	volumes, err := manager.runtime.ListVolumes(ctx)
	if err != nil {
		manager.log.WarnContext(ctx, "Failed to list volumes for unlisted volume removal", "error", err)
		return
	}
	for _, volume := range unlistedVolumes(current, volumes) {
		if err := manager.runtime.DeleteVolume(ctx, volume.ID); err != nil {
			if ctx.Err() == nil {
				manager.log.WarnContext(ctx, "Failed to remove a volume the desired state does not list", "volume_id", volume.ID, "error", err)
			}
			continue
		}
		manager.log.InfoContext(ctx, "Removed a volume the desired state does not list",
			"volume_id", volume.ID, "size_gib", volume.SizeGiB, "created_at", volume.CreatedAt, "revision", current.Revision)
	}
}

func unlistedVolumes(current *apiclient.MachineWorkloadDesiredState, volumes []microvm.Volume) []microvm.Volume {
	listed := make(map[string]bool, len(current.Volumes))
	for _, volumeID := range current.Volumes {
		listed[volumeID.String()] = true
	}
	listedBefore := current.GeneratedAt.Add(-unlistedVolumeClockSkew)
	var unlisted []microvm.Volume
	for _, volume := range volumes {
		if listed[volume.ID] || volume.Attachment != nil || volume.CreatedAt.IsZero() || !volume.CreatedAt.Before(listedBefore) {
			continue
		}
		unlisted = append(unlisted, volume)
	}
	return unlisted
}
