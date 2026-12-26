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

package preflight

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/gpu"
)

func DetectGPUs(context.Context, *slog.Logger) ([]microvm.GPU, error) {
	return gpu.Discover()
}

func GPUUsage(context.Context) (map[string]int, error) {
	return nil, nil
}

func CheckGPUIsolation(gpus []microvm.GPU) error {
	return checkEach(gpus, func(device microvm.GPU) error {
		if device.IOMMUGroup == gpu.NoIOMMUGroup {
			return errors.New("no IOMMU group; the IOMMU is off")
		}
		foreign, err := gpu.ForeignEndpoints(device)
		if err != nil {
			return err
		}
		if len(foreign) > 0 {
			return fmt.Errorf("its IOMMU group %d also holds %s", device.IOMMUGroup, strings.Join(foreign, ", "))
		}
		return nil
	})
}

func CheckGPUReserved(gpus []microvm.GPU) error {
	return checkEach(gpus, func(device microvm.GPU) error {
		driver, err := gpu.BoundDriver(device.PCIAddress)
		if err != nil {
			return err
		}
		if driver != "" && driver != gpu.VFIODriver {
			return fmt.Errorf("this computer uses it through the driver %s", driver)
		}
		return nil
	})
}

func checkEach(gpus []microvm.GPU, check func(microvm.GPU) error) error {
	var failures []error
	for _, device := range gpus {
		if err := check(device); err != nil {
			failures = append(failures, fmt.Errorf("GPU %s: %w", device.PCIAddress, err))
		}
	}
	return errors.Join(failures...)
}
