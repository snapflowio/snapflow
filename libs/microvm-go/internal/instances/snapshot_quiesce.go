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

package instances

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func (m *Manager) prepareGuestForSnapshot(ctx context.Context, metadata instancestore.Record) error {
	instance := m.volumeInstance(metadata)
	quiesceRoot := func(quiesceCtx context.Context, client *controlclient.Client) error {
		_, err := m.volumes.RetryWhileWriteback(quiesceCtx, instance, func() error { return client.PrepareFork(quiesceCtx) })
		return err
	}
	var quiesceVolumes vm.GuestVolumeHook
	if mountPaths := volumes.WritableMountPaths(instance.Attachments); len(mountPaths) > 0 {
		quiesceVolumes = func(quiesceCtx context.Context, client *controlclient.Client) error {
			_, err := m.volumes.RetryWhileWriteback(quiesceCtx, instance, func() error { return client.FreezeVolumes(quiesceCtx, mountPaths) })
			return err
		}
	}
	return m.launcher.VM(records.VMSpec(metadata)).QuiesceForSnapshot(ctx, quiesceRoot, quiesceVolumes)
}

func (m *Manager) resumeGuestAfterSnapshot(ctx context.Context, metadata instancestore.Record) error {
	var thawVolumes vm.GuestVolumeHook
	if len(volumes.WritableMountPaths(records.MountedVolumes(metadata.VolumeAttachments))) > 0 {
		thawVolumes = volumes.ThawAfterSnapshot
	}
	return m.launcher.VM(records.VMSpec(metadata)).ResumeAfterSnapshot(ctx, thawVolumes)
}

func (m *Manager) quiesceGuestForSnapshot(ctx context.Context, metadata *instancestore.Record, operation string) error {
	if metadata == nil {
		return fmt.Errorf("instance metadata is required")
	}
	instance := m.launcher.VM(records.VMSpec(*metadata))
	if err := instance.PrepareWorkloadSave(ctx, operation); err != nil {
		return err
	}
	if err := m.prepareGuestForSnapshot(ctx, *metadata); err != nil {
		instance.ResumeWorkloadSave(context.WithoutCancel(ctx))
		return err
	}
	metadata.SnapshotIdentityQuiesced = true
	metadata.SnapshotControlAuthToken = metadata.ControlAuthToken
	if err := instancestore.Write(m.paths, *metadata); err != nil {
		resumeErr := m.resumeGuestAfterSnapshot(context.WithoutCancel(ctx), *metadata)
		instance.ResumeWorkloadSave(context.WithoutCancel(ctx))
		metadata.SnapshotIdentityQuiesced = false
		metadata.SnapshotControlAuthToken = ""
		return errors.Join(
			fmt.Errorf("persist quiesced instance identity: %w", err),
			annotate("resume instance identity after persistence failure", resumeErr),
		)
	}
	return nil
}

func (m *Manager) whileSourceHeld(ctx context.Context, metadata *instancestore.Record, capture func(context.Context) error) error {
	source := m.launcher.VM(records.VMSpec(*metadata))
	if m.features.DiskFreeze {
		return source.WithDisksFrozen(ctx, []string{guestconfig.OverlayDiskSerial}, capture)
	}
	if err := source.Pause(ctx); err != nil {
		return err
	}
	if err := m.persistSnapshotPause(metadata); err != nil {
		return err
	}
	return capture(ctx)
}

func (m *Manager) persistSnapshotPause(metadata *instancestore.Record) error {
	if metadata == nil {
		return fmt.Errorf("instance metadata is required")
	}
	if err := m.persistSessionRuntimeState(metadata, microvm.StatePaused); err != nil {
		return fmt.Errorf("persist instance snapshot pause: %w", err)
	}
	return nil
}

func liveSnapshotSource(metadata instancestore.Record) bool {
	return metadata.SnapshotIdentityQuiesced && !metadata.RestoreIdentityPending &&
		(metadata.State == microvm.StateStarted || metadata.State == microvm.StatePaused)
}

func (m *Manager) resumeSnapshotSource(ctx context.Context, metadata *instancestore.Record) error {
	if metadata == nil {
		return fmt.Errorf("instance metadata is required")
	}
	if _, err := m.launcher.VM(records.VMSpec(*metadata)).ResumeIfPaused(ctx); err != nil {
		return fmt.Errorf("resume snapshot source VM: %w", err)
	}
	guestErr := m.resumeGuestAfterSnapshot(ctx, *metadata)
	m.launcher.VM(records.VMSpec(*metadata)).ResumeWorkloadSave(ctx)
	if guestErr == nil {
		metadata.SnapshotIdentityQuiesced = false
		metadata.SnapshotControlAuthToken = ""
	}
	if err := m.PersistState(metadata, microvm.StateStarted); err != nil {
		return errors.Join(guestErr, fmt.Errorf("persist resumed snapshot source: %w", err))
	}
	return guestErr
}
