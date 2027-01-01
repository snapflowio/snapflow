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

//go:build linux

package vm

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/vmm/jailed"
)

func (v *VM) Snapshot(ctx context.Context, path string) (returnErr error) {
	startedAt := time.Now()
	if err := v.launcher.PrepareSnapshotDirectory(v.spec.ID, path); err != nil {
		return err
	}
	if err := jailed.LiftDiskWriteLimits(ctx, v.spec.ID); err != nil {
		return fmt.Errorf("lift VMM disk write limits for the snapshot: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, v.RestoreSnapshotWriteLimits(context.WithoutCancel(ctx)))
	}()
	preparedAt := time.Now()
	if err := v.launcher.backend.Monitor(v.spec.SocketPath).Snapshot(ctx, path); err != nil {
		return err
	}
	if err := cloudhypervisor.FinalizeStagedSnapshot(path); err != nil {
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

func (v *VM) RestoreSnapshotWriteLimits(ctx context.Context) error {
	disks, err := v.spec.disks()
	if err != nil {
		return err
	}
	if err := jailed.RestoreDiskWriteLimits(ctx, vmm.Config{
		ID:    v.spec.ID,
		VCPUs: int(max(1, v.spec.CPUQuota)),
		Disks: disks,
		Jail:  vmm.JailPaths{Root: v.launcher.paths.InstanceJailRoot(v.spec.ID)},
	}); err != nil {
		return fmt.Errorf("restore VMM disk write limits after the snapshot: %w", err)
	}
	return nil
}
