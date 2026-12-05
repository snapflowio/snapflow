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
	"path/filepath"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/pci"
	"github.com/snapflowio/microvm-go/internal/state"
)

func (b *Backend) assignGPUDevices(ctx context.Context, metadata state.InstanceMetadata) ([]gpu.Assignment, error) {
	if metadata.GPUQuota <= 0 {
		return nil, nil
	}
	b.gpuAllocationMu.Lock()
	defer b.gpuAllocationMu.Unlock()
	activeAssignments, err := b.activeGPUAssignmentsLocked(metadata.ID)
	if err != nil {
		return nil, microvm.Errorf(
			microvm.CodeGPUAssignmentFailed,
			operationAssignGPUs,
			"inspect active GPU assignments: %v",
			err,
		)
	}
	gpuDevices, err := b.gpuManager.Assign(ctx, gpu.Request{
		Count: metadata.GPUQuota,
		Commit: func(assignments []gpu.Assignment) error {
			return b.writeGPULeaseJournal(metadata.ID, assignments)
		},
		Clear: func() error {
			return b.removeGPULeaseJournal(metadata.ID)
		},
	}, activeAssignments)
	if err != nil {
		code := microvm.CodeGPUAssignmentFailed
		if errors.Is(err, gpu.ErrInsufficientDevices) {
			code = microvm.CodeInsufficientGPU
		}
		return nil, microvm.Errorf(code, operationAssignGPUs, "assign passthrough GPU devices: %w", err)
	}
	paths := make([]string, 0, len(gpuDevices))
	for _, device := range gpuDevices {
		paths = appendGPUExclusions(paths, device)
	}
	b.pendingGPU[metadata.ID] = append([]string(nil), paths...)
	return gpuDevices, nil
}

func gpuPCIPaths(assignments []gpu.Assignment) []string {
	paths := make([]string, 0, len(assignments))
	for _, assignment := range assignments {
		paths = append(paths, assignment.SysfsPath)
	}
	return paths
}

func (b *Backend) releaseGPUDevices(ctx context.Context, metadata *state.InstanceMetadata) error {
	if metadata == nil || len(metadata.GPUAssignments) == 0 {
		return nil
	}
	if err := b.gpuManager.Release(ctx, metadata.GPUAssignments); err != nil {
		return err
	}
	if err := b.removeGPULeaseJournal(metadata.ID); err != nil {
		return err
	}
	metadata.GPUAssignments = nil
	metadata.PCIDevices = nil
	return nil
}

func (b *Backend) activeGPUAssignmentsLocked(excludeInstanceID string) (map[string]struct{}, error) {
	assignments := map[string]struct{}{}
	metadatas, err := state.ListInstanceMetadata(b.paths)
	if err != nil {
		return nil, fmt.Errorf("list instance metadata: %w", err)
	}
	for _, metadata := range metadatas {
		if metadata.ID != excludeInstanceID {
			addInstanceGPUExclusions(assignments, metadata)
		}
	}
	for instanceID, devices := range b.pendingGPU {
		if instanceID == excludeInstanceID {
			continue
		}
		for _, device := range devices {
			addGPUExclusion(assignments, device)
		}
	}
	return assignments, nil
}

func addInstanceGPUExclusions(assignments map[string]struct{}, metadata state.InstanceMetadata) {
	for _, device := range metadata.PCIDevices {
		addGPUExclusion(assignments, device)
	}
	for _, device := range metadata.GPUAssignments {
		addGPUExclusion(assignments, device.PCIAddress)
		addGPUExclusion(assignments, device.SysfsPath)
		for _, binding := range device.Bindings {
			addGPUExclusion(assignments, binding.PCIAddress)
		}
	}
}

func appendGPUExclusions(paths []string, device gpu.Assignment) []string {
	paths = append(paths, device.PCIAddress, device.SysfsPath)
	for _, binding := range device.Bindings {
		paths = append(paths, binding.PCIAddress, filepath.Join(pci.DevicesPath, binding.PCIAddress))
	}
	return paths
}

func addGPUExclusion(excluded map[string]struct{}, device string) {
	if device == "" {
		return
	}
	excluded[device] = struct{}{}
	if base := filepath.Base(device); base != "." && base != string(filepath.Separator) {
		excluded[base] = struct{}{}
		excluded[filepath.Join(pci.DevicesPath, base)] = struct{}{}
	}
}

func (b *Backend) finishGPUAssignment(instanceID string) {
	b.gpuAllocationMu.Lock()
	delete(b.pendingGPU, instanceID)
	b.gpuAllocationMu.Unlock()
}

func reservesGPUDevices(runtimeState microvm.State) bool {
	switch runtimeState {
	case microvm.StateCreating,
		microvm.StateStarting,
		microvm.StateStarted,
		microvm.StatePaused,
		microvm.StateRestoring,
		microvm.StateStopping,
		microvm.StateDestroying:
		return true
	default:
		return false
	}
}
