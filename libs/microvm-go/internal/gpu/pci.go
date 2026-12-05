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

package gpu

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
)

const (
	pciDevicesPath  = "/sys/bus/pci/devices"
	pciDriversPath  = "/sys/bus/pci/drivers"
	iommuGroupsPath = "/sys/kernel/iommu_groups"
	NoIOMMUGroup    = -1
	NvidiaVendorID  = "10de"
	amdVendorID     = "1002"
	intelVendorID   = "8086"
)

const (
	vendorFile        = "vendor"
	classFile         = "class"
	driverLink        = "driver"
	iommuGroupLink    = "iommu_group"
	iommuDevicesDir   = "devices"
	classPrefixLength = 4
	bridgeClass       = "0604"
	vgaClass          = "0300"
	display3DClass    = "0302"
	hexPrefix         = "0x"
)

const (
	nvidiaVendor        = "NVIDIA"
	amdVendor           = "AMD"
	intelVendor         = "Intel"
	unknownVendor       = "Unknown"
	nvidiaDeviceName    = "NVIDIA GPU"
	display3DDeviceName = "3D controller"
	displayDeviceName   = "Display controller"
)

var PCIAddressPattern = regexp.MustCompile(`^[0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7]$`)

var errNotGPU = errors.New("the PCI device is not a GPU")

func Discover() ([]microvm.GPU, error) {
	entries, err := os.ReadDir(pciDevicesPath)
	if err != nil {
		return nil, fmt.Errorf("read PCI devices: %w", err)
	}
	devices := make([]microvm.GPU, 0)
	for _, entry := range entries {
		if !PCIAddressPattern.MatchString(entry.Name()) {
			continue
		}
		if device, err := ReadDevice(entry.Name()); err == nil {
			devices = append(devices, device)
		}
	}
	return devices, nil
}

func ReadDevice(address string) (microvm.GPU, error) {
	class := classPrefix(address)
	if class != vgaClass && class != display3DClass {
		return microvm.GPU{}, fmt.Errorf("%s: %w", address, errNotGPU)
	}
	vendorID, err := readSysfs(filepath.Join(pciDevicesPath, address, vendorFile))
	if err != nil {
		return microvm.GPU{}, fmt.Errorf("read vendor for %s: %w", address, err)
	}
	vendorID = strings.TrimPrefix(vendorID, hexPrefix)
	return microvm.GPU{
		PCIAddress: address,
		VendorID:   vendorID,
		Vendor:     vendorName(vendorID),
		Name:       deviceName(vendorID, class),
		IOMMUGroup: IOMMUGroup(address),
		Driver:     boundDriver(address),
	}, nil
}

func isBridge(address string) bool {
	return classPrefix(address) == bridgeClass
}

func IOMMUGroup(address string) int {
	target, err := os.Readlink(filepath.Join(pciDevicesPath, address, iommuGroupLink))
	if err != nil {
		return NoIOMMUGroup
	}
	group, err := strconv.Atoi(filepath.Base(target))
	if err != nil {
		return NoIOMMUGroup
	}
	return group
}

func IOMMUGroupEndpoints(group int) ([]string, error) {
	entries, err := os.ReadDir(filepath.Join(iommuGroupsPath, strconv.Itoa(group), iommuDevicesDir))
	if err != nil {
		return nil, fmt.Errorf("read IOMMU group %d: %w", group, err)
	}
	addresses := make([]string, 0, len(entries))
	for _, entry := range entries {
		if !entry.IsDir() && entry.Type()&os.ModeSymlink == 0 || isBridge(entry.Name()) {
			continue
		}
		addresses = append(addresses, entry.Name())
	}
	slices.Sort(addresses)
	return addresses, nil
}

func boundDriver(address string) string {
	target, err := os.Readlink(filepath.Join(pciDevicesPath, address, driverLink))
	if err != nil {
		return ""
	}
	return filepath.Base(target)
}

func classPrefix(address string) string {
	class, err := readSysfs(filepath.Join(pciDevicesPath, address, classFile))
	if err != nil {
		return ""
	}
	class = strings.TrimPrefix(class, hexPrefix)
	if len(class) < classPrefixLength {
		return ""
	}
	return class[:classPrefixLength]
}

func readSysfs(path string) (string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(data)), nil
}

func vendorName(vendorID string) string {
	switch vendorID {
	case NvidiaVendorID:
		return nvidiaVendor
	case amdVendorID:
		return amdVendor
	case intelVendorID:
		return intelVendor
	default:
		return unknownVendor
	}
}

func deviceName(vendorID, class string) string {
	switch {
	case vendorID == NvidiaVendorID:
		return nvidiaDeviceName
	case class == display3DClass:
		return display3DDeviceName
	default:
		return displayDeviceName
	}
}
