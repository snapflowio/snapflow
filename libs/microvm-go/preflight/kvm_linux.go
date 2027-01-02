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
	"errors"
	"fmt"
	"os"
	"slices"
	"strings"
)

const (
	kvmDevicePath           = "/dev/kvm"
	cpuInfoPath             = "/proc/cpuinfo"
	cpuFlagsField           = "flags"
	cpuInfoSeparator        = ":"
	intelVirtualizationFlag = "vmx"
	amdVirtualizationFlag   = "svm"
)

func CheckKVM() error {
	info, err := os.Stat(kvmDevicePath)
	if errors.Is(err, os.ErrNotExist) {
		return missingKVM()
	}
	if err != nil {
		return fmt.Errorf("inspect %s: %w", kvmDevicePath, err)
	}
	if info.IsDir() {
		return fmt.Errorf("%s is a directory, expected device", kvmDevicePath)
	}
	file, err := os.OpenFile(kvmDevicePath, os.O_RDWR, 0)
	if errors.Is(err, os.ErrPermission) {
		return fmt.Errorf("%s exists but this user cannot open it for reading and writing; run Snapflow as root", kvmDevicePath)
	}
	if err != nil {
		return fmt.Errorf("open %s: %w", kvmDevicePath, err)
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close %s: %w", kvmDevicePath, err)
	}
	return nil
}

func missingKVM() error {
	flags, err := cpuFlags()
	switch {
	case err != nil:
		return fmt.Errorf("%s is missing, and the CPU's virtualization support is unknown: %w", kvmDevicePath, err)
	case len(flags) == 0:
		return fmt.Errorf("%s is missing; the kvm module is not loaded or virtualization is disabled", kvmDevicePath)
	case slices.Contains(flags, intelVirtualizationFlag) || slices.Contains(flags, amdVirtualizationFlag):
		return fmt.Errorf("%s is missing although the CPU supports virtualization; the kvm module is not loaded", kvmDevicePath)
	case slices.Contains(flags, virtualMachineFlag):
		return fmt.Errorf("%s is missing and the CPU reports no %s or %s flag, because this is a virtual machine "+
			"without nested virtualization", kvmDevicePath, intelVirtualizationFlag, amdVirtualizationFlag)
	default:
		return fmt.Errorf("%s is missing and the CPU reports no %s or %s flag, so virtualization is off in the firmware",
			kvmDevicePath, intelVirtualizationFlag, amdVirtualizationFlag)
	}
}

func cpuFlags() ([]string, error) {
	data, err := os.ReadFile(cpuInfoPath)
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", cpuInfoPath, err)
	}
	for line := range strings.Lines(string(data)) {
		field, value, found := strings.Cut(line, cpuInfoSeparator)
		if found && strings.TrimSpace(field) == cpuFlagsField {
			return strings.Fields(value), nil
		}
	}
	return nil, nil
}
