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
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/vm"
)

func (m *Manager) PrepareSnapshot(ctx context.Context, sourceID string, target vm.Spec, assets vm.Assets) (bool, error) {
	snapshotPath := m.config.Paths.InstanceLatestSnapshot(target.ID)
	if err := m.config.Launcher.PrepareSnapshotDirectory(target.ID, snapshotPath); err != nil {
		return false, err
	}
	targetConfig, err := m.config.Launcher.HypervisorConfig(ctx, target, assets)
	if err != nil {
		return false, err
	}
	request := cloudhypervisor.ForkPrepareRequest{
		SnapshotPath:  snapshotPath,
		SourceDataDir: m.config.Paths.InstanceDir(sourceID),
		TargetDataDir: m.config.Paths.InstanceDir(target.ID),
		Target:        targetConfig,
	}
	result, err := cloudhypervisor.PrepareFork(ctx, request)
	if err != nil {
		return false, err
	}
	if result.Prepared {
		return true, nil
	}
	if err := os.RemoveAll(snapshotPath); err != nil {
		return false, fmt.Errorf("remove incompatible fork snapshot: %w", err)
	}
	return false, nil
}
