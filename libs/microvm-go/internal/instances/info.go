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
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

func (m *Manager) Info(ctx context.Context, instanceID string) (microvm.Info, error) {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return microvm.Info{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.infoLocked(ctx, instanceID)
}

func (m *Manager) infoLocked(ctx context.Context, instanceID string) (microvm.Info, error) {
	state, err := m.stateLocked(ctx, instanceID)
	if err != nil {
		return microvm.Info{}, fmt.Errorf("deduce instance state: %w", err)
	}
	metadata, err := instancestore.Read(m.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) && state == microvm.StateUnknown {
		return microvm.Info{State: state, RestartStatus: microvm.RestartStatus{}}, nil
	}
	if err != nil {
		return microvm.Info{}, fmt.Errorf("read instance info: %w", err)
	}
	return m.recordInfo(ctx, metadata, state)
}

func (m *Manager) recordInfo(ctx context.Context, metadata instancestore.Record, state microvm.State) (microvm.Info, error) {
	metadata.State = state
	info := infoFromRecord(metadata)
	if !m.features.Fork {
		return info, nil
	}
	forkDiskGiB, err := m.forks.DiskGiB(ctx, metadata, func() *vm.VM { return m.launcher.VM(records.VMSpec(metadata)) })
	if err != nil {
		return microvm.Info{}, fmt.Errorf("measure the fork cost of the instance: %w", err)
	}
	info.ForkDiskGiB = forkDiskGiB
	return info, nil
}

func (m *Manager) stateLocked(ctx context.Context, instanceID string) (microvm.State, error) {
	metadata, err := instancestore.Read(m.paths, instanceID)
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
	if process := m.launcher.VM(records.VMSpec(metadata)).Process(ctx); process.Running() {
		if err := m.adoptRunningProcess(&metadata, process); err != nil {
			return microvm.StateError, err
		}
		return microvm.StateStarted, nil
	}
	if err := m.recordUnexpectedExit(ctx, &metadata); err != nil {
		return microvm.StateError, err
	}
	return microvm.StateStopped, nil
}
