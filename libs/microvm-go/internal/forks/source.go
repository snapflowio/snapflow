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

package forks

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/filecopy"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/vm"
)

func Validate(instanceID string, source instancestore.Record) error {
	if err := checkSource(source); err != nil {
		return err
	}
	if source.ID != instanceID {
		return microvm.Errorf(
			microvm.CodeSnapshotSourceMismatch,
			Operation,
			"snapshot source does not match the requested instance",
		)
	}
	if capturesMemory(source) {
		return snapshots.CheckMemoryPolicy(source)
	}
	return nil
}

func capturesMemory(source instancestore.Record) bool {
	return source.State == microvm.StateStarted || source.State == microvm.StateStandby
}

func checkSource(source instancestore.Record) error {
	if len(source.VolumeAttachments) > 0 {
		return microvm.Errorf(
			microvm.CodeUnsupported,
			Operation,
			"instances with persistent volumes cannot be forked; snapshot or clone each volume explicitly",
		)
	}
	switch source.State {
	case microvm.StateStarted, microvm.StateStopped, microvm.StateStandby, microvm.StateError:
		return nil
	case microvm.StatePaused:
		return microvm.Errorf(
			microvm.CodeInvalidState,
			Operation,
			"paused instances must be resumed before forking so guest identity can be quiesced",
		)
	default:
		return microvm.Errorf(
			microvm.CodeInvalidState,
			Operation,
			"instance must be stopped, in standby, or in an error state before it can be forked",
		)
	}
}

func (m *Manager) Materialize(ctx context.Context, source instancestore.Record, forkID string, fastFork bool, options Options) error {
	targetDir := m.config.Paths.InstanceDir(forkID)
	copyOptions := filecopy.Options{
		SkipRelativePaths: map[string]struct{}{
			filepath.Base(m.config.Paths.InstanceMetadata(source.ID)): {},
		},
	}
	if options.ShareSnapshotMemory {
		memoryPath, err := m.snapshotMemoryRelativePath(source.ID)
		if err != nil {
			return err
		}
		copyOptions.HardlinkRelativePaths = map[string]struct{}{memoryPath: {}}
	}
	if source.State == microvm.StateStarted {
		copyOptions.SkipRelativePaths[filepath.Base(m.config.Paths.InstanceSnapshotsDir(source.ID))] = struct{}{}
	}
	if err := filecopy.Dir(ctx, m.config.Paths.InstanceDir(source.ID), targetDir, copyOptions); err != nil {
		return err
	}
	if source.State == microvm.StateStarted {
		return m.claimStagedSnapshot(source.ID, forkID)
	}
	if fastFork {
		return nil
	}
	if err := os.RemoveAll(m.config.Paths.InstanceLatestSnapshot(forkID)); err != nil {
		return fmt.Errorf("remove inherited fork snapshot: %w", err)
	}
	return nil
}

func (m *Manager) snapshotMemoryRelativePath(instanceID string) (string, error) {
	memoryPath := filepath.Join(m.config.Paths.InstanceLatestSnapshot(instanceID), cloudhypervisor.SnapshotMemoryFile)
	relative, err := filepath.Rel(m.config.Paths.InstanceDir(instanceID), memoryPath)
	if err != nil {
		return "", fmt.Errorf("locate the template snapshot memory: %w", err)
	}
	return relative, nil
}

func (m *Manager) claimStagedSnapshot(sourceID, targetID string) error {
	if err := os.MkdirAll(m.config.Paths.InstanceSnapshotsDir(targetID), vm.DirectoryMode); err != nil {
		return fmt.Errorf("create fork snapshot directory: %w", err)
	}
	if err := os.Rename(m.config.Paths.InstanceStagedSnapshot(sourceID), m.config.Paths.InstanceLatestSnapshot(targetID)); err != nil {
		return fmt.Errorf("move the source snapshot into the fork: %w", err)
	}
	if err := fileio.SyncPaths(m.config.Paths.InstanceLatestSnapshot(targetID)); err != nil {
		return fmt.Errorf("commit the fork snapshot: %w", err)
	}
	return nil
}

func (m *Manager) StandbySnapshotReady(source instancestore.Record) (bool, error) {
	if !source.SnapshotIdentityQuiesced || !m.config.Snapshots.OwnsLatest(source) {
		return false, nil
	}
	info, err := os.Stat(m.config.Paths.InstanceLatestSnapshot(source.ID))
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("inspect standby fork snapshot: %w", err)
	}
	return info.IsDir(), nil
}
