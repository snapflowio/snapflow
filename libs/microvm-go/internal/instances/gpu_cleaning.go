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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const gpuCleanerMemoryGiB = 2

func (m *Manager) cleanGPU(ctx context.Context, assignment gpu.Assignment) (fsmaintenance.GPUReport, error) {
	var result fsmaintenance.Result
	err := m.runUtilityVM(ctx, utilityRun{
		memoryGiB: gpuCleanerMemoryGiB,
		prepare: func(id string) (instancestore.Record, error) {
			return m.prepareGPUCleaner(ctx, id, assignment)
		},
		use: func(metadata instancestore.Record) (err error) {
			result, err = m.requestMaintenance(ctx, metadata, fsmaintenance.Request{Operation: fsmaintenance.OperationCleanGPU})
			return err
		},
	})
	return result.GPU, err
}

func (m *Manager) prepareGPUCleaner(ctx context.Context, id string, assignment gpu.Assignment) (instancestore.Record, error) {
	platform := imageref.MachinePlatform().String()
	metadata, err := m.newUtilityRecord(ctx, id, platform, microvm.CreateRequest{
		MemoryQuota: gpuCleanerMemoryGiB, GPUQuota: 1, Capabilities: gpu.GuestFeatures(),
	})
	if err != nil {
		return instancestore.Record{}, err
	}
	if err := m.preparePlatformBundles(ctx, &metadata, platform); err != nil {
		return instancestore.Record{}, err
	}
	assignments := []gpu.Assignment{assignment}
	metadata.FilesystemMaintenance = string(fsmaintenance.OperationCleanGPU)
	metadata.GPUAssignments = records.GPUAssignmentRecords(assignments)
	metadata.PCIDevices = gpu.DevicePaths(assignments)
	if err := m.writeUtilityConfig(metadata, vm.UtilityBoot{InitMode: guestconfig.InitModeFilesystemMaintenance}); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}
