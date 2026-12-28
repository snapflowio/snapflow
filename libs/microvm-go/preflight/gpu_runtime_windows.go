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

//go:build windows

package preflight

import (
	"errors"
	"fmt"
	"slices"

	"github.com/snapflowio/microvm-go/internal/gpu"
)

const (
	gpuUpdateDetail      = "Windows has the security update that shared GPUs need"
	gpuUpdateRemediation = "install the latest Windows 11 updates and restart the computer"
	gpuDriverDetail      = "the NVIDIA driver is current and has the files workloads need"
	gpuDriverRemediation = "install the current NVIDIA driver, run `wsl --install --no-distribution`, then restart the computer"
	gpuSharingDetail     = "Windows can share every NVIDIA GPU of this computer with a workload"
)

func SharedGPURequirements() ([]Requirement, error) {
	adapters, err := gpu.NvidiaAdapters()
	if err != nil {
		return nil, fmt.Errorf("list the GPUs of this computer: %w", err)
	}
	if len(adapters) == 0 {
		return nil, nil
	}
	return evaluate([]requirementCheck{
		{check: RequirementGPUUpdate, detail: gpuUpdateDetail, remediation: gpuUpdateRemediation, run: gpu.CheckWindowsUpdate},
		{
			check: RequirementGPUDriver, detail: gpuDriverDetail, remediation: gpuDriverRemediation,
			run: func() error { return checkAdapters(adapters, gpu.Adapter.CheckDriver) },
		},
		{
			check: RequirementGPUSharing, detail: gpuSharingDetail, remediation: gpuDriverRemediation,
			run: func() error { return checkAdapters(adapters, gpu.Adapter.CheckOffered) },
		},
	}), nil
}

func checkAdapters(adapters []gpu.Adapter, check func(gpu.Adapter) error) error {
	var failures []error
	for _, adapter := range adapters {
		if err := check(adapter); err != nil {
			failures = append(failures, fmt.Errorf("GPU %s: %w", adapter.PCIAddress, err))
		}
	}
	return errors.Join(failures...)
}

func driverStarting() bool {
	adapters, err := gpu.NvidiaAdapters()
	return err == nil && slices.ContainsFunc(adapters, func(adapter gpu.Adapter) bool { return adapter.DriverFiles != "" })
}
