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
	"encoding/binary"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	pciDevicesPath    = "/sys/bus/pci/devices"
	iommuGroupsPath   = "/sys/kernel/iommu_groups"
	NoIOMMUGroup      = -1
	pciConfigBytes    = 4
	unansweredConfig  = 0xffffffff
	pciFunctionMarker = "."
)

const (
	vendorFile        = "vendor"
	deviceFile        = "device"
	classFile         = "class"
	configFile        = "config"
	driverLink        = "driver"
	iommuGroupLink    = "iommu_group"
	iommuDevicesDir   = "devices"
	classPrefixLength = len(hexPrefix) + 4
	bridgeClass       = hexPrefix + "0604"
	vgaClass          = hexPrefix + "0300"
	display3DClass    = hexPrefix + "0302"
)

var pciAddressPattern = regexp.MustCompile(`^[0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7]$`)

func Discover() ([]microvm.GPU, error) {
	entries, err := os.ReadDir(pciDevicesPath)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read PCI devices: %w", err)
	}
	var devices []microvm.GPU
	for _, entry := range entries {
		address := entry.Name()
		if !pciAddressPattern.MatchString(address) {
			continue
		}
		class, err := classPrefix(address)
		if err != nil {
			return nil, err
		}
		if class != vgaClass && class != display3DClass {
			continue
		}
		vendorID, vendorErr := readAttribute(address, vendorFile)
		deviceID, deviceErr := readAttribute(address, deviceFile)
		if err := errors.Join(vendorErr, deviceErr); err != nil {
			return nil, err
		}
		if vendorID == hexPrefix+nvidiaVendorID {
			devices = append(devices, microvm.GPU{PCIAddress: address, PCIDeviceID: deviceID, IOMMUGroup: iommuGroup(address)})
		}
	}
	return devices, nil
}

func iommuGroup(address string) int {
	target, err := os.Readlink(devicePath(address, iommuGroupLink))
	if err != nil {
		return NoIOMMUGroup
	}
	group, err := strconv.Atoi(filepath.Base(target))
	if err != nil {
		return NoIOMMUGroup
	}
	return group
}

func groupEndpoints(group int) ([]string, error) {
	entries, err := os.ReadDir(filepath.Join(iommuGroupsPath, strconv.Itoa(group), iommuDevicesDir))
	if err != nil {
		return nil, fmt.Errorf("read IOMMU group %d: %w", group, err)
	}
	addresses := make([]string, 0, len(entries))
	for _, entry := range entries {
		class, err := classPrefix(entry.Name())
		if err != nil {
			return nil, err
		}
		if class != bridgeClass {
			addresses = append(addresses, entry.Name())
		}
	}
	return addresses, nil
}

func ForeignEndpoints(device microvm.GPU) ([]string, error) {
	endpoints, err := groupEndpoints(device.IOMMUGroup)
	if err != nil {
		return nil, err
	}
	return slices.DeleteFunc(endpoints, func(endpoint string) bool { return pciSlot(endpoint) == pciSlot(device.PCIAddress) }), nil
}

func pciSlot(address string) string {
	slot, _, _ := strings.Cut(address, pciFunctionMarker)
	return slot
}

func BoundDriver(address string) (string, error) {
	target, err := os.Readlink(devicePath(address, driverLink))
	if errors.Is(err, os.ErrNotExist) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read the driver of %s: %w", address, err)
	}
	return filepath.Base(target), nil
}

func answers(address string) (answered bool, returnErr error) {
	config, err := os.Open(devicePath(address, configFile))
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("open the PCI settings of %s: %w", address, err)
	}
	defer func() { returnErr = errors.Join(returnErr, fileio.Close(config, "PCI settings of "+address)) }()
	identity := make([]byte, pciConfigBytes)
	if _, err := config.ReadAt(identity, 0); err != nil {
		return false, fmt.Errorf("read the PCI settings of %s: %w", address, err)
	}
	return binary.LittleEndian.Uint32(identity) != unansweredConfig, nil
}

func classPrefix(address string) (string, error) {
	class, err := readAttribute(address, classFile)
	if err != nil {
		return "", err
	}
	if len(class) < classPrefixLength {
		return "", fmt.Errorf("PCI device %s has the malformed class %q", address, class)
	}
	return class[:classPrefixLength], nil
}

func readAttribute(address, name string) (string, error) {
	data, err := os.ReadFile(devicePath(address, name))
	if err != nil {
		return "", fmt.Errorf("read the %s of PCI device %s: %w", name, address, err)
	}
	return strings.TrimSpace(string(data)), nil
}

func writeAttribute(address, name, value string) error {
	if err := os.WriteFile(devicePath(address, name), []byte(value), fileio.WriteOnlyFile); err != nil {
		return fmt.Errorf("set the %s of PCI device %s: %w", name, address, err)
	}
	return nil
}

func devicePath(address string, parts ...string) string {
	return filepath.Join(append([]string{pciDevicesPath, address}, parts...)...)
}
