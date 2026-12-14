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

//go:build linux

package preflight

import (
	"fmt"
	"log/slog"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/gpu"
)

func PassthroughGPUCount(info microvm.GPUInventory) (int, error) {
	if len(info.Devices) == 0 {
		return 0, nil
	}
	discovered, err := gpu.Discover()
	if err != nil {
		return 0, fmt.Errorf("discover passthrough GPUs: %w", err)
	}
	return passthroughCapableCount(info, discovered), nil
}

func IncludeLeasedGPUs(info microvm.GPUInventory, leased []microvm.GPU, logger *slog.Logger) microvm.GPUInventory {
	logger = loggerOrDiscard(logger)
	known := make(map[string]struct{}, len(info.Devices)+len(leased))
	for _, device := range info.Devices {
		known[normalizePCIBusID(device.PCIAddress)] = struct{}{}
	}
	devices := slices.Clone(info.Devices)
	for _, lease := range leased {
		address := normalizePCIBusID(lease.PCIAddress)
		if _, seen := known[address]; seen {
			continue
		}
		if !gpu.PCIAddressPattern.MatchString(address) {
			logger.Warn("a GPU lease names an invalid PCI address", "pci_address", lease.PCIAddress)
			continue
		}
		device, err := gpu.ReadDevice(address)
		if err != nil {
			logger.Warn("a leased GPU is no longer a GPU on this machine", "pci_address", address, "error", err)
			continue
		}
		known[address] = struct{}{}
		devices = append(devices, microvm.GPU{
			Index:      len(devices),
			PCIAddress: address,
			Name:       normalizeGPUName(device.Vendor + " " + lease.Model),
			Vendor:     device.Vendor,
			Model:      lease.Model,
		})
	}
	if len(devices) == len(info.Devices) {
		return info
	}
	return summarizeGPUs(devices)
}
