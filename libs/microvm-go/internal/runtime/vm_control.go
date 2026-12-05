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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/state"
)

func (b *Backend) pauseVM(ctx context.Context, metadata state.InstanceMetadata) error {
	return cloudhypervisor.NewClient(metadata.SocketPath).Pause(ctx)
}

func (b *Backend) resumeVM(ctx context.Context, metadata state.InstanceMetadata) error {
	return cloudhypervisor.NewClient(metadata.SocketPath).Resume(ctx)
}

func (b *Backend) vmIsPaused(ctx context.Context, metadata state.InstanceMetadata) (bool, error) {
	info, err := cloudhypervisor.NewClient(metadata.SocketPath).Info(ctx)
	if err != nil {
		return false, err
	}
	switch info.State {
	case cloudhypervisor.VMStatePaused:
		return true, nil
	case cloudhypervisor.VMStateRunning:
		return false, nil
	default:
		return false, fmt.Errorf("unexpected VM state %q", info.State)
	}
}

func (b *Backend) snapshotVM(ctx context.Context, metadata *state.InstanceMetadata, path string) (returnErr error) {
	startedAt := time.Now()
	if err := b.prepareSnapshot(metadata.ID, path); err != nil {
		return err
	}
	disks, err := instanceDisks(*metadata)
	if err != nil {
		return err
	}
	restoreLimits, err := cloudhypervisor.LiftSnapshotWriteLimits(ctx, cloudhypervisor.Config{
		ID:    vmmSlot(*metadata),
		VCPUs: int(maxInt64(1, metadata.CPUQuota)),
		Disks: disks,
		Jail:  cloudhypervisor.JailPaths{Root: b.paths.InstanceJailRoot(metadata.ID)},
	})
	if err != nil {
		return fmt.Errorf("lift VMM disk write limits for the snapshot: %w", err)
	}
	defer func() {
		if restoreErr := restoreLimits(context.WithoutCancel(ctx)); restoreErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("restore VMM disk write limits after the snapshot: %w", restoreErr))
		}
	}()
	preparedAt := time.Now()
	destination := b.vmmViewPath(*metadata, path)
	if err := cloudhypervisor.NewClient(metadata.SocketPath).Snapshot(ctx, destination); err != nil {
		return err
	}
	if err := cloudhypervisor.FinalizeStagedSnapshot(path, b.paths.InstanceDir(vmmSlot(*metadata)), b.paths.InstanceDir(metadata.ID)); err != nil {
		return fmt.Errorf("prepare the snapshot for copy-on-write restore: %w", err)
	}
	metadata.SnapshotVMMVersion = metadata.VMMVersion
	slog.InfoContext(ctx, "microVM snapshot written",
		"instance_id", metadata.ID,
		"vmm_version", metadata.VMMVersion,
		"total_ms", time.Since(startedAt).Milliseconds(),
		"prepare_ms", preparedAt.Sub(startedAt).Milliseconds(),
		"write_ms", time.Since(preparedAt).Milliseconds(),
	)
	return nil
}

func instanceMemoryBytes(metadata state.InstanceMetadata) int64 {
	return maxInt64(1, metadata.MemoryQuota) * bytesPerGiB
}

type restoredMemoryMode string

const (
	restoredMemoryCopyOnWrite restoredMemoryMode = "copyonwrite"
	restoredMemoryCopy        restoredMemoryMode = "copy"
	restoredMemoryUnknown     restoredMemoryMode = "unknown"
)

type restoredVM struct {
	process    cloudhypervisor.Process
	memoryMode restoredMemoryMode
}

func (b *Backend) restoreVM(ctx context.Context, spec cloudhypervisor.Config, snapshotPath string) (restoredVM, error) {
	if err := b.prepareRestoreSockets(ctx, spec); err != nil {
		return restoredVM{}, err
	}
	process, err := cloudhypervisor.Restore(ctx, spec, snapshotPath, cloudhypervisor.RestoreOptions{SerialLogPath: spec.SerialLogPath})
	if err != nil {
		return restoredVM{}, newRestoreFailure(microvm.CodeRestoreFailed, err)
	}
	return restoredVM{process: process, memoryMode: observeRestoredMemory(ctx, spec.ID, process)}, nil
}

func (b *Backend) prepareSnapshotDirectory(instanceID, path string) error {
	if err := os.MkdirAll(path, instanceVMMDirectoryMode); err != nil {
		return fmt.Errorf("create snapshot directory: %w", err)
	}
	identity, err := b.jailIdentities.Assign(instanceID)
	if err != nil {
		return fmt.Errorf("resolve VMM identity: %w", err)
	}
	if err := jail.GrantTree(path, identity.UID, identity.GID); err != nil {
		return fmt.Errorf("give the VMM its snapshot directory: %w", err)
	}
	return nil
}
