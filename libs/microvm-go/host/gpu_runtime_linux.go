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

package host

import (
	"fmt"
	"log/slog"
	"slices"

	"github.com/snapflowio/microvm-go"
)

func PassthroughGPUCount(info microvm.GPUInventory) (int, error) {
	if len(info.Devices) == 0 {
		return 0, nil
	}
	discovered, err := DiscoverPassthroughGPUs()
	if err != nil {
		return 0, fmt.Errorf("discover passthrough GPUs: %w", err)
	}
	return passthroughCapableCount(info, discovered), nil
}

func IncludeLeasedGPUs(info microvm.GPUInventory, leased []microvm.GPU) microvm.GPUInventory {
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
		if !PCIAddressPattern.MatchString(address) {
			slog.Warn("a GPU lease names an invalid PCI address", "pci_address", lease.PCIAddress)
			continue
		}
		device, err := readGPUDevice(address)
		if err != nil || !isGPUDevice(device) {
			slog.Warn("a leased GPU is no longer a GPU on this host", "pci_address", address, "error", err)
			continue
		}
		known[address] = struct{}{}
		devices = append(devices, microvm.GPU{
			Index:      len(devices),
			PCIAddress: address,
			Name:       normalizeGPUName(device.VendorName + " " + lease.Model),
			Vendor:     device.VendorName,
			Model:      lease.Model,
		})
	}
	if len(devices) == len(info.Devices) {
		return info
	}
	return summarizeGPUs(devices)
}
