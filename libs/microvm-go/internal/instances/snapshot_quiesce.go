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
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func (m *Manager) prepareGuestForSnapshot(ctx context.Context, metadata instancestore.Record) error {
	instance := m.volumeInstance(metadata)
	quiesceRoot := func(quiesceCtx context.Context, client *guestcontrol.Client) error {
		_, err := m.volumes.RetryWhileWriteback(quiesceCtx, instance, func() error { return client.PrepareFork(quiesceCtx) })
		return err
	}
	var quiesceVolumes vm.GuestVolumeHook
	if mountPaths := volumes.WritableMountPaths(instance.Attachments); len(mountPaths) > 0 {
		quiesceVolumes = func(quiesceCtx context.Context, client *guestcontrol.Client) error {
			_, err := m.volumes.RetryWhileWriteback(quiesceCtx, instance, func() error { return client.FreezeVolumes(quiesceCtx, mountPaths) })
			return err
		}
	}
	return m.launcher.VM(vmSpec(metadata)).QuiesceForSnapshot(ctx, quiesceRoot, quiesceVolumes)
}

func (m *Manager) resumeGuestAfterSnapshot(ctx context.Context, metadata instancestore.Record) error {
	var thawVolumes vm.GuestVolumeHook
	if len(volumes.WritableMountPaths(mountedVolumes(metadata.VolumeAttachments))) > 0 {
		thawVolumes = volumes.ThawAfterSnapshot
	}
	return m.launcher.VM(vmSpec(metadata)).ResumeAfterSnapshot(ctx, thawVolumes)
}

func (m *Manager) quiesceGuestForSnapshot(ctx context.Context, metadata *instancestore.Record) error {
	if metadata == nil {
		return fmt.Errorf("instance metadata is required")
	}
	if err := m.prepareGuestForSnapshot(ctx, *metadata); err != nil {
		return err
	}
	metadata.SnapshotIdentityQuiesced = true
	metadata.SnapshotControlAuthToken = metadata.ControlAuthToken
	if err := instancestore.Write(m.paths, *metadata); err != nil {
		resumeErr := m.resumeGuestAfterSnapshot(context.WithoutCancel(ctx), *metadata)
		metadata.SnapshotIdentityQuiesced = false
		metadata.SnapshotControlAuthToken = ""
		return errors.Join(
			fmt.Errorf("persist quiesced instance identity: %w", err),
			annotate("resume instance identity after persistence failure", resumeErr),
		)
	}
	return nil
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

func (m *Manager) resumeSnapshotSource(ctx context.Context, metadata *instancestore.Record) error {
	if metadata == nil {
		return fmt.Errorf("instance metadata is required")
	}
	instance := m.launcher.VM(vmSpec(*metadata))
	paused, err := instance.Paused(ctx)
	if err != nil {
		return fmt.Errorf("inspect snapshot source VM state: %w", err)
	}
	if paused {
		err = instance.Resume(ctx)
	}
	if err != nil {
		return fmt.Errorf("resume snapshot source VM: %w", err)
	}
	if err := m.resumeGuestAfterSnapshot(ctx, *metadata); err != nil {
		return err
	}
	metadata.SnapshotIdentityQuiesced = false
	metadata.SnapshotControlAuthToken = ""
	if err := m.PersistState(metadata, microvm.StateStarted); err != nil {
		return fmt.Errorf("persist resumed snapshot source: %w", err)
	}
	return nil
}

func (m *Manager) recoverQuiescedSnapshotSource(ctx context.Context, metadata *instancestore.Record) error {
	if metadata == nil {
		return fmt.Errorf("instance metadata is required")
	}
	paused, err := m.launcher.VM(vmSpec(*metadata)).Paused(ctx)
	if err != nil {
		return fmt.Errorf("inspect quiesced snapshot source: %w", err)
	}
	if paused {
		return m.resumeSnapshotSource(ctx, metadata)
	}
	if err := m.resumeGuestAfterSnapshot(ctx, *metadata); err != nil {
		return err
	}
	metadata.SnapshotIdentityQuiesced = false
	metadata.SnapshotControlAuthToken = ""
	if err := m.PersistState(metadata, microvm.StateStarted); err != nil {
		return fmt.Errorf("persist recovered snapshot source: %w", err)
	}
	return nil
}
