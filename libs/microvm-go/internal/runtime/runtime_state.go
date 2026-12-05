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
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/state"
)

func (b *Backend) RuntimeInfo(ctx context.Context, instanceID string) (microvm.Info, error) {
	guard, err := b.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return microvm.Info{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return b.runtimeInfoLocked(ctx, instanceID)
}

func (b *Backend) runtimeInfoLocked(ctx context.Context, instanceID string) (microvm.Info, error) {
	runtimeState, err := b.deduceRuntimeStateLocked(ctx, instanceID)
	if err != nil {
		return microvm.Info{}, fmt.Errorf("deduce instance state: %w", err)
	}
	metadata, err := state.ReadInstanceMetadata(b.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) && runtimeState == microvm.StateUnknown {
		return microvm.Info{State: runtimeState, RestartStatus: microvm.RestartStatus{}}, nil
	}
	if err != nil {
		return microvm.Info{}, fmt.Errorf("read instance runtime info: %w", err)
	}
	return b.runtimeInfo(ctx, metadata, runtimeState)
}

func (b *Backend) runtimeInfo(ctx context.Context, metadata state.InstanceMetadata, runtimeState microvm.State) (microvm.Info, error) {
	info := runtimeInfoFromMetadata(metadata)
	info.State = runtimeState
	metadata.State = runtimeState
	forkDiskGiB, err := b.forkDiskGiB(ctx, metadata)
	if err != nil {
		return microvm.Info{}, fmt.Errorf("measure the fork cost of the instance: %w", err)
	}
	info.ForkDiskGiB = forkDiskGiB
	return info, nil
}

func (b *Backend) deduceRuntimeStateLocked(ctx context.Context, instanceID string) (microvm.State, error) {
	metadata, err := state.ReadInstanceMetadata(b.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return microvm.StateUnknown, nil
		}
		return microvm.StateError, err
	}
	if metadata.State == "" {
		return microvm.StateUnknown, nil
	}
	if metadata.State != microvm.StateStarted {
		return metadata.State, nil
	}
	if process := b.runningProcess(ctx, metadata); process.Running() {
		if err := b.adoptRunningProcess(&metadata, process); err != nil {
			return microvm.StateError, err
		}
		return microvm.StateStarted, nil
	}
	if err := b.recordUnexpectedExit(ctx, &metadata); err != nil {
		return microvm.StateError, err
	}
	return microvm.StateStopped, nil
}
