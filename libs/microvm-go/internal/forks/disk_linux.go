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

package forks

import (
	"context"
	"fmt"

	"github.com/prometheus/procfs"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/guestmemory"
)

func (m *Manager) DiskGiB(ctx context.Context, source instancestore.Record, sourceVM func() *vm.VM) (int64, error) {
	if checkSource(source) != nil || source.TemplateSeed {
		return 0, nil
	}
	if source.State == microvm.StateStarted {
		return m.liveDiskGiB(ctx, source, sourceVM())
	}
	if m.config.CloneAvailable {
		return 0, nil
	}
	copied, err := diskusage.TreeAllocatedBytes(m.config.Paths.InstanceSnapshotsDir(source.ID))
	if err != nil {
		return 0, fmt.Errorf("measure the snapshot a fork copies: %w", err)
	}
	return admission.DiskGiB(copied), nil
}

func (m *Manager) liveDiskGiB(ctx context.Context, source instancestore.Record, sourceVM *vm.VM) (int64, error) {
	fullMemoryGiB := source.MemoryQuota
	running := sourceVM.Process(ctx)
	if !m.config.CloneAvailable || !running.Running() {
		return fullMemoryGiB, nil
	}
	mapped, err := guestmemory.MapsMemoryFile(running.PID)
	if err != nil {
		return 0, fmt.Errorf("inspect the restore source of the fork source: %w", err)
	}
	if !mapped {
		return fullMemoryGiB, nil
	}
	process, err := procfs.NewProc(running.PID)
	if err != nil {
		return 0, fmt.Errorf("open the VMM process of the fork source: %w", err)
	}
	status, err := process.NewStatus()
	if err != nil {
		return 0, fmt.Errorf("measure the private memory of the fork source: %w", err)
	}
	return min(fullMemoryGiB, admission.DiskGiB(int64(status.RssAnon+status.VmSwap))), nil
}
