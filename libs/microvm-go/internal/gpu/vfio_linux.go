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
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	VFIODriver           = "vfio-pci"
	noDriver             = "snapflow-none"
	modprobeBinary       = "modprobe"
	driversProbePath     = "/sys/bus/pci/drivers_probe"
	driverOverrideFile   = "driver_override"
	driverUnbindFile     = "driver/unbind"
	deepSleepFile        = "d3cold_allowed"
	resetMethodFile      = "reset_method"
	functionReset        = "flr"
	resetFile            = "reset"
	subordinateResetFile = "reset_subordinate"
	resetTrigger         = "1"
	noResetReason        = "Linux 6.13 or newer is needed to reset this GPU between rentals"
	sharedBridgeReason   = "a reset of this GPU would also reset %s; move the GPU to another slot"
	kernelFalse          = "0"
	vfioGroupDirectory   = "/dev/vfio"
	inUseReason          = "another program on this computer uses this GPU, for example a virtual machine of yours"
)

func takeOver(ctx context.Context, device microvm.GPU) error {
	if output, err := exec.CommandContext(ctx, modprobeBinary, VFIODriver).CombinedOutput(); err != nil {
		return fmt.Errorf("load the %s driver: %w: %s", VFIODriver, err, strings.TrimSpace(string(output)))
	}
	endpoints, err := groupEndpoints(device.IOMMUGroup)
	if err != nil {
		return err
	}
	for _, endpoint := range endpoints {
		if endpoint == device.PCIAddress {
			continue
		}
		if err := detachDriver(endpoint); err != nil {
			return err
		}
	}
	return attachVFIO(device.PCIAddress)
}

func detachDriver(address string) error {
	if err := writeAttribute(address, driverOverrideFile, noDriver); err != nil {
		return err
	}
	driver, err := BoundDriver(address)
	if err != nil || driver == "" {
		return err
	}
	return writeAttribute(address, driverUnbindFile, address)
}

func attachVFIO(address string) error {
	driver, err := BoundDriver(address)
	if err != nil {
		return err
	}
	if driver == "" {
		if err := writeAttribute(address, driverOverrideFile, VFIODriver); err != nil {
			return err
		}
		if err := os.WriteFile(driversProbePath, []byte(address), fileio.WriteOnlyFile); err != nil {
			return fmt.Errorf("attach GPU %s to %s: %w", address, VFIODriver, err)
		}
		if driver, err = BoundDriver(address); err != nil {
			return err
		}
	}
	if driver != VFIODriver {
		return fmt.Errorf("GPU %s uses the driver %q instead of %s", address, driver, VFIODriver)
	}
	return writeAttribute(address, deepSleepFile, kernelFalse)
}

type cardReset struct {
	device string
	file   string
}

func resetOf(device microvm.GPU) (reset cardReset, impossible string, returnErr error) {
	methods, err := readAttribute(device.PCIAddress, resetMethodFile)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return cardReset{}, "", err
	}
	if slices.Contains(strings.Fields(methods), functionReset) {
		return cardReset{device: device.PCIAddress, file: resetFile}, "", nil
	}
	resolved, err := filepath.EvalSymlinks(devicePath(device.PCIAddress))
	if err != nil {
		return cardReset{}, "", fmt.Errorf("find the bridge above %s: %w", device.PCIAddress, err)
	}
	bridge := filepath.Dir(resolved)
	reset = cardReset{device: filepath.Base(bridge), file: subordinateResetFile}
	if _, err := os.Stat(devicePath(reset.device, reset.file)); errors.Is(err, os.ErrNotExist) {
		return cardReset{}, noResetReason, nil
	} else if err != nil {
		return cardReset{}, "", fmt.Errorf("find the reset of bridge %s: %w", reset.device, err)
	}
	foreign, err := foreignBelow(bridge, device)
	if err != nil {
		return cardReset{}, "", err
	}
	if len(foreign) > 0 {
		return cardReset{}, fmt.Sprintf(sharedBridgeReason, strings.Join(foreign, ", ")), nil
	}
	return reset, "", nil
}

func claimGroup(device microvm.GPU) (release func() error, err error) {
	group, err := os.OpenFile(filepath.Join(vfioGroupDirectory, strconv.Itoa(device.IOMMUGroup)), os.O_RDWR, 0)
	switch {
	case errors.Is(err, os.ErrNotExist):
		return func() error { return nil }, nil
	case errors.Is(err, syscall.EBUSY):
		return nil, errors.New(inUseReason)
	case err != nil:
		return nil, fmt.Errorf("claim GPU %s: %w", device.PCIAddress, err)
	default:
		return group.Close, nil
	}
}

func resetCard(device microvm.GPU) (returnErr error) {
	release, err := claimGroup(device)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, release()) }()
	reset, impossible, err := resetOf(device)
	if err != nil {
		return err
	}
	if impossible != "" {
		return errors.New(impossible)
	}
	if reset.file == resetFile {
		if err := writeAttribute(device.PCIAddress, resetMethodFile, functionReset); err != nil {
			return err
		}
	}
	if err := writeAttribute(reset.device, reset.file, resetTrigger); err != nil {
		return fmt.Errorf("%w: the reset failed: %w", errCardFault, err)
	}
	answered, err := answers(device.PCIAddress)
	if err != nil {
		return err
	}
	if !answered {
		return fmt.Errorf("%w: it stopped answering after a reset", errCardFault)
	}
	return nil
}

func foreignBelow(bridge string, device microvm.GPU) ([]string, error) {
	members, err := groupEndpoints(device.IOMMUGroup)
	if err != nil {
		return nil, err
	}
	var foreign []string
	err = filepath.WalkDir(bridge, func(path string, entry fs.DirEntry, walkErr error) error {
		if errors.Is(walkErr, os.ErrNotExist) {
			return nil
		}
		if walkErr != nil {
			return walkErr
		}
		address := entry.Name()
		if path == bridge || !entry.IsDir() || !pciAddressPattern.MatchString(address) || slices.Contains(members, address) {
			return nil
		}
		class, err := classPrefix(address)
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		if err != nil {
			return err
		}
		if class != bridgeClass {
			foreign = append(foreign, address)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list the devices below bridge %s: %w", filepath.Base(bridge), err)
	}
	return foreign, nil
}
