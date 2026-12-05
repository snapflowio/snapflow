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

package runtime

import (
	"context"
	"fmt"

	"github.com/prometheus/procfs"
	"github.com/snapflowio/microvm-go/hypervisor/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/diskusage"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/types"
)

func (b *Backend) forkDiskGiB(ctx context.Context, source state.InstanceMetadata) (int64, error) {
	if validateForkSource(source) != nil || source.TemplateSeed || isPoolMember(source) {
		return 0, nil
	}
	if source.State == types.RuntimeStateStarted {
		return b.liveForkDiskGiB(ctx, source)
	}
	if b.cloneAvailable {
		return 0, nil
	}
	copied, err := diskusage.TreeAllocatedBytes(b.paths.InstanceSnapshotsDir(source.ID))
	if err != nil {
		return 0, fmt.Errorf("measure the snapshot a fork copies: %w", err)
	}
	return bytesToGiBCeil(copied), nil
}

func (b *Backend) liveForkDiskGiB(ctx context.Context, source state.InstanceMetadata) (int64, error) {
	fullMemoryGiB := source.MemoryQuota
	running := b.runningProcess(ctx, source)
	if !b.cloneAvailable || !running.Running() {
		return fullMemoryGiB, nil
	}
	mapped, err := vmmMapsMemoryFile(running.PID, cloudhypervisor.SnapshotMemoryFile)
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
	return min(fullMemoryGiB, bytesToGiBCeil(int64(status.RssAnon+status.VmSwap))), nil
}
