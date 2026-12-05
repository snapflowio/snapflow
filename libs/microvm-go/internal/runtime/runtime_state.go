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

	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/restartpolicy"
	"github.com/snapflowio/microvm-go/types"
)

func (b *Backend) RuntimeInfo(ctx context.Context, instanceID string) (types.RuntimeInfo, error) {
	guard, err := b.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return types.RuntimeInfo{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return b.runtimeInfoLocked(ctx, instanceID)
}

func (b *Backend) runtimeInfoLocked(ctx context.Context, instanceID string) (types.RuntimeInfo, error) {
	runtimeState, err := b.deduceRuntimeStateLocked(ctx, instanceID)
	if err != nil {
		return types.RuntimeInfo{}, fmt.Errorf("deduce instance state: %w", err)
	}
	metadata, err := state.ReadInstanceMetadata(b.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) && runtimeState == types.RuntimeStateUnknown {
		return types.RuntimeInfo{State: runtimeState, RestartStatus: restartpolicy.Status{}}, nil
	}
	if err != nil {
		return types.RuntimeInfo{}, fmt.Errorf("read instance runtime info: %w", err)
	}
	return b.runtimeInfo(ctx, metadata, runtimeState)
}

func (b *Backend) runtimeInfo(ctx context.Context, metadata state.InstanceMetadata, runtimeState types.RuntimeState) (types.RuntimeInfo, error) {
	info := runtimeInfoFromMetadata(metadata)
	info.State = runtimeState
	metadata.State = runtimeState
	forkDiskGiB, err := b.forkDiskGiB(ctx, metadata)
	if err != nil {
		return types.RuntimeInfo{}, fmt.Errorf("measure the fork cost of the instance: %w", err)
	}
	info.ForkDiskGiB = forkDiskGiB
	return info, nil
}

func (b *Backend) deduceRuntimeStateLocked(ctx context.Context, instanceID string) (types.RuntimeState, error) {
	metadata, err := state.ReadInstanceMetadata(b.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return types.RuntimeStateUnknown, nil
		}
		return types.RuntimeStateError, err
	}
	if metadata.State == "" {
		return types.RuntimeStateUnknown, nil
	}
	if metadata.State != types.RuntimeStateStarted {
		return metadata.State, nil
	}
	if process := b.runningProcess(ctx, metadata); process.Running() {
		if err := b.adoptRunningProcess(&metadata, process); err != nil {
			return types.RuntimeStateError, err
		}
		return types.RuntimeStateStarted, nil
	}
	if err := b.recordUnexpectedExit(ctx, &metadata); err != nil {
		return types.RuntimeStateError, err
	}
	return types.RuntimeStateStopped, nil
}
