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

package vm

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
)

func (v *VM) Pause(ctx context.Context) error {
	return cloudhypervisor.NewClient(v.spec.SocketPath).Pause(ctx)
}

func (v *VM) Resume(ctx context.Context) error {
	return cloudhypervisor.NewClient(v.spec.SocketPath).Resume(ctx)
}

func (v *VM) Paused(ctx context.Context) (bool, error) {
	info, err := cloudhypervisor.NewClient(v.spec.SocketPath).Info(ctx)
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

func (v *VM) ResumeIfPaused(ctx context.Context) (bool, error) {
	paused, err := v.Paused(ctx)
	if err != nil {
		return false, fmt.Errorf("inspect the VM state: %w", err)
	}
	if !paused {
		return false, nil
	}
	if err := v.Resume(ctx); err != nil {
		return false, fmt.Errorf("resume the paused VM: %w", err)
	}
	return true, nil
}

func (v *VM) Snapshot(ctx context.Context, path string) (returnErr error) {
	startedAt := time.Now()
	paths := v.launcher.paths
	if err := v.launcher.PrepareSnapshotDirectory(v.spec.ID, path); err != nil {
		return err
	}
	disks, err := v.spec.disks()
	if err != nil {
		return err
	}
	restoreLimits, err := cloudhypervisor.LiftSnapshotWriteLimits(ctx, cloudhypervisor.Config{
		ID:    v.spec.Slot(),
		VCPUs: int(max(1, v.spec.CPUQuota)),
		Disks: disks,
		Jail:  cloudhypervisor.JailPaths{Root: paths.InstanceJailRoot(v.spec.ID)},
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
	if err := cloudhypervisor.NewClient(v.spec.SocketPath).Snapshot(ctx, v.viewPath(path)); err != nil {
		return err
	}
	if err := cloudhypervisor.FinalizeStagedSnapshot(path, paths.InstanceDir(v.spec.Slot()), paths.InstanceDir(v.spec.ID)); err != nil {
		return fmt.Errorf("prepare the snapshot for copy-on-write restore: %w", err)
	}
	v.launcher.logger.InfoContext(ctx, "microVM snapshot written",
		"instance_id", v.spec.ID,
		"vmm_version", v.spec.VMMVersion,
		"total_ms", time.Since(startedAt).Milliseconds(),
		"prepare_ms", preparedAt.Sub(startedAt).Milliseconds(),
		"write_ms", time.Since(preparedAt).Milliseconds(),
	)
	return nil
}

func (v *VM) viewPath(machinePath string) string {
	slot := v.spec.Slot()
	if slot == v.spec.ID {
		return machinePath
	}
	instanceDir := v.launcher.paths.InstanceDir(v.spec.ID)
	relative, inside := strings.CutPrefix(machinePath, instanceDir+string(filepath.Separator))
	if !inside {
		return machinePath
	}
	return filepath.Join(v.launcher.paths.InstanceDir(slot), relative)
}
