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
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/vm"
)

func (m *Manager) PodStats(ctx context.Context, instanceID string) (microvm.PodStats, error) {
	instance, err := m.runningWorkload(instanceID, operationSamplePod)
	if err != nil {
		return microvm.PodStats{}, err
	}
	stats, err := instance.PodStats(ctx)
	if err != nil {
		return microvm.PodStats{}, fmt.Errorf("%s: %w", operationSamplePod, err)
	}
	return stats, nil
}

func (m *Manager) RestartContainer(ctx context.Context, instanceID, container string) error {
	instance, err := m.runningWorkload(instanceID, operationRestartContainer)
	if err != nil {
		return err
	}
	if err := instance.RestartContainer(ctx, container); err != nil {
		return fmt.Errorf("%s: %w", operationRestartContainer, err)
	}
	return nil
}

func (m *Manager) runningWorkload(instanceID, operation string) (*vm.VM, error) {
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return nil, err
	}
	if metadata.State != microvm.StateStarted || !controlPlaneManaged(metadata) {
		return nil, microvm.Errorf(microvm.CodeInvalidState, operation, "the instance must be a running workload")
	}
	return m.launcher.VM(vmSpec(metadata)), nil
}
