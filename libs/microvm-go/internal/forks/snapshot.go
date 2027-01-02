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

	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor"
)

func (m *Manager) PrepareSnapshot(ctx context.Context, sourceID string, target vmspec.Spec, assets vm.Assets) error {
	snapshotPath := m.config.Paths.InstanceLatestSnapshot(target.ID)
	if err := m.config.Launcher.PrepareSnapshotDirectory(target.ID, snapshotPath); err != nil {
		return err
	}
	targetConfig, err := m.config.Launcher.HypervisorConfig(ctx, target, assets)
	if err != nil {
		return err
	}
	request := cloudhypervisor.ForkPrepareRequest{
		SnapshotPath:  snapshotPath,
		SourceDataDir: m.config.Paths.InstanceDir(sourceID),
		TargetDataDir: m.config.Paths.InstanceDir(target.ID),
		Target:        targetConfig,
	}
	return cloudhypervisor.PrepareFork(ctx, request)
}
