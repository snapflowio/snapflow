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
	"errors"
	"fmt"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/gpu"
)

const pciFunctionSeparator = "."

func NvidiaGPUs() ([]microvm.GPU, error) {
	devices, err := gpu.Discover()
	if err != nil {
		return nil, err
	}
	nvidia := make([]microvm.GPU, 0, len(devices))
	for _, device := range devices {
		if strings.EqualFold(device.VendorID, gpu.NvidiaVendorID) {
			nvidia = append(nvidia, device)
		}
	}
	return nvidia, nil
}

func CheckIOMMUGroups(gpus []microvm.GPU) error {
	var failures []error
	for _, device := range gpus {
		if device.IOMMUGroup == gpu.NoIOMMUGroup {
			failures = append(failures, fmt.Errorf("GPU %s has no IOMMU group; the IOMMU is off", device.PCIAddress))
			continue
		}
		endpoints, err := gpu.IOMMUGroupEndpoints(device.IOMMUGroup)
		if err != nil {
			failures = append(failures, fmt.Errorf("GPU %s: %w", device.PCIAddress, err))
			continue
		}
		slot := pciSlot(device.PCIAddress)
		var foreign []string
		for _, endpoint := range endpoints {
			if pciSlot(endpoint) != slot {
				foreign = append(foreign, endpoint)
			}
		}
		if len(foreign) > 0 {
			failures = append(failures, fmt.Errorf("IOMMU group %d of GPU %s also holds %s", device.IOMMUGroup, device.PCIAddress, strings.Join(foreign, ", ")))
		}
	}
	return errors.Join(failures...)
}

func pciSlot(address string) string {
	if index := strings.LastIndex(address, pciFunctionSeparator); index >= 0 {
		return address[:index]
	}
	return address
}

func passthroughCapableCount(info microvm.GPUInventory, discovered []microvm.GPU) int {
	capable := make(map[string]struct{}, len(discovered))
	for _, device := range discovered {
		if device.IOMMUGroup != gpu.NoIOMMUGroup {
			capable[normalizePCIBusID(device.PCIAddress)] = struct{}{}
		}
	}
	count := 0
	for _, device := range info.Devices {
		if _, found := capable[normalizePCIBusID(device.PCIAddress)]; found {
			count++
		}
	}
	return count
}
