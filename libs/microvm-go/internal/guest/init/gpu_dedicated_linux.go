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

package guestinit

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"golang.org/x/sys/unix"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	nvidiaModule    = "nvidia"
	nvidiaUVMModule = "nvidia_uvm"
	gpuModuleSuffix = ".ko"

	nvidiaModuleParameters    = "NVreg_ModifyDeviceFiles=0 NVreg_DynamicPowerManagement=0"
	nvidiaUVMModuleParameters = "uvm_disable_hmm=1"

	firmwareSearchPath = "/sys/module/firmware_class/parameters/path"
	nvidiaCardsPath    = "/proc/driver/nvidia/gpus"
	nvidiaCardDetails  = "information"
	nvidiaMinorField   = "Device Minor"
	deviceMajorsPath   = "/proc/devices"
	characterDevices   = "Character devices:"

	nvidiaMajorName      = "nvidia"
	nvidiaUVMMajorName   = "nvidia-uvm"
	nvidiaControlDevice  = "/dev/nvidiactl"
	nvidiaCardDevice     = "/dev/nvidia"
	nvidiaUVMDevice      = "/dev/nvidia-uvm"
	nvidiaUVMToolsDevice = "/dev/nvidia-uvm-tools"
	nvidiaControlMinor   = 255
	nvidiaUVMMinor       = 0
	nvidiaUVMToolsMinor  = 1
	minorBits            = 32

	dedicatedGPULibraryTarget = "/usr/lib/snapflow-gpu"
	openCLDriverPath          = "etc/OpenCL/vendors/nvidia.icd"

	securityFilesystem = "securityfs"
	securityDirectory  = "/sys/kernel/security"
	lockdownPath       = securityDirectory + "/lockdown"
	lockdownIntegrity  = "integrity"
	kexecDisabledPath  = "/proc/sys/kernel/kexec_load_disabled"
	kexecDisabled      = "1"
	lockdownActive     = "[" + lockdownIntegrity + "]"

	gpuReleaseInterval = 100 * time.Millisecond
)

var errNoGPUFound = errors.New("the NVIDIA driver found no GPU")

type gpuModule struct {
	name       string
	parameters string
}

func prepareDedicatedGPU(ctx context.Context) (gpu *guestGPU, returnErr error) {
	kernelLog, err := openKernelLog()
	if err != nil {
		return nil, err
	}
	gpu = &guestGPU{libraries: dedicatedGPULibraryTarget, failures: make(chan error, 1)}
	defer func() {
		if returnErr != nil {
			returnErr = errors.Join(kernelLog.explain(returnErr), gpu.release(ctx), kernelLog.Close())
		}
	}()
	if err := os.WriteFile(firmwareSearchPath, []byte(filepath.Join(guest.GPUDriverMountPath, "firmware")), fileio.SharedFile); err != nil {
		return nil, fmt.Errorf("point the kernel at the GPU firmware: %w", err)
	}
	for _, module := range []gpuModule{
		{name: nvidiaModule, parameters: nvidiaModuleParameters},
		{name: nvidiaUVMModule, parameters: nvidiaUVMModuleParameters},
	} {
		if err := loadGPUModule(module); err != nil {
			return nil, err
		}
		gpu.modules = append(gpu.modules, module.name)
	}
	devices, err := createGPUDevices(gpu)
	if err != nil {
		return nil, err
	}
	if err := lockKernel(); err != nil {
		return nil, err
	}
	gpu.binds = dedicatedGPUBinds(devices)
	go kernelLog.watch(gpu.failures)
	return gpu, nil
}

func loadGPUModule(module gpuModule) (returnErr error) {
	path := filepath.Join(guest.GPUDriverMountPath, "modules", strings.ReplaceAll(module.name, "_", "-")+gpuModuleSuffix)
	file, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open the GPU kernel module: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	if err := unix.FinitModule(int(file.Fd()), module.parameters, 0); err != nil {
		return fmt.Errorf("load the GPU kernel module %s: %w", module.name, err)
	}
	return nil
}

func createGPUDevices(gpu *guestGPU) ([]string, error) {
	majors, err := characterDeviceMajors()
	if err != nil {
		return nil, err
	}
	cards, err := gpuMinors()
	if err != nil {
		return nil, err
	}
	devices := []string{nvidiaControlDevice, nvidiaUVMDevice, nvidiaUVMToolsDevice}
	if err := errors.Join(
		createCharacterDevice(nvidiaControlDevice, majors[nvidiaMajorName], nvidiaControlMinor),
		createCharacterDevice(nvidiaUVMDevice, majors[nvidiaUVMMajorName], nvidiaUVMMinor),
		createCharacterDevice(nvidiaUVMToolsDevice, majors[nvidiaUVMMajorName], nvidiaUVMToolsMinor),
	); err != nil {
		return nil, err
	}
	for _, minor := range cards {
		path := nvidiaCardDevice + strconv.FormatUint(uint64(minor), 10)
		if err := createCharacterDevice(path, majors[nvidiaMajorName], minor); err != nil {
			return nil, err
		}
		card, err := os.OpenFile(path, os.O_RDWR, 0)
		if err != nil {
			return nil, fmt.Errorf("the driver could not start the GPU: %w", err)
		}
		gpu.held = append(gpu.held, card)
		devices = append(devices, path)
	}
	return devices, nil
}

func gpuMinors() ([]uint32, error) {
	cards, err := os.ReadDir(nvidiaCardsPath)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("list the GPUs of the driver: %w", err)
	}
	minors := make([]uint32, 0, len(cards))
	for _, card := range cards {
		details, err := os.ReadFile(filepath.Join(nvidiaCardsPath, card.Name(), nvidiaCardDetails))
		if err != nil {
			return nil, fmt.Errorf("read the details of GPU %s: %w", card.Name(), err)
		}
		for line := range strings.Lines(string(details)) {
			field, value, _ := strings.Cut(line, ":")
			if strings.TrimSpace(field) != nvidiaMinorField {
				continue
			}
			minor, err := strconv.ParseUint(strings.TrimSpace(value), 10, minorBits)
			if err != nil {
				return nil, fmt.Errorf("read the device number of GPU %s: %w", card.Name(), err)
			}
			minors = append(minors, uint32(minor))
		}
	}
	if len(minors) == 0 {
		return nil, errNoGPUFound
	}
	slices.Sort(minors)
	return minors, nil
}

func characterDeviceMajors() (majors map[string]uint32, returnErr error) {
	file, err := os.Open(deviceMajorsPath)
	if err != nil {
		return nil, fmt.Errorf("list the device numbers: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	majors = make(map[string]uint32)
	lines := bufio.NewScanner(file)
	inCharacterDevices := false
	for lines.Scan() {
		line := strings.TrimSpace(lines.Text())
		if strings.HasSuffix(line, ":") {
			inCharacterDevices = line == characterDevices
			continue
		}
		number, name, found := strings.Cut(line, " ")
		if !inCharacterDevices || !found {
			continue
		}
		major, err := strconv.ParseUint(number, 10, minorBits)
		if err != nil {
			return nil, fmt.Errorf("read device number %q: %w", line, err)
		}
		majors[name] = uint32(major)
	}
	if err := lines.Err(); err != nil {
		return nil, fmt.Errorf("list the device numbers: %w", err)
	}
	for _, name := range []string{nvidiaMajorName, nvidiaUVMMajorName} {
		if _, registered := majors[name]; !registered {
			return nil, fmt.Errorf("the kernel has no %s devices after the driver was loaded", name)
		}
	}
	return majors, nil
}

func createCharacterDevice(path string, major, minor uint32) error {
	if err := unix.Mknod(path, unix.S_IFCHR|gpuDeviceMode, int(unix.Mkdev(major, minor))); err != nil && !errors.Is(err, unix.EEXIST) {
		return fmt.Errorf("create the GPU device %s: %w", path, err)
	}
	if err := os.Chmod(path, gpuDeviceMode); err != nil {
		return fmt.Errorf("open the GPU device to workloads: %w", err)
	}
	return nil
}

func lockKernel() error {
	if err := os.WriteFile(kexecDisabledPath, []byte(kexecDisabled), fileio.PrivateFile); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("stop the kernel from starting another kernel: %w", err)
	}
	if err := mountOnce(securityFilesystem, securityDirectory, securityFilesystem, ""); err != nil {
		return err
	}
	if err := os.WriteFile(lockdownPath, []byte(lockdownIntegrity), fileio.PrivateFile); err != nil {
		return fmt.Errorf("lock the kernel against direct access to the GPU: %w", err)
	}
	state, err := os.ReadFile(lockdownPath)
	if err != nil {
		return fmt.Errorf("check the kernel lock: %w", err)
	}
	if !strings.Contains(string(state), lockdownActive) {
		return fmt.Errorf("the kernel did not lock direct access to the GPU: %s", strings.TrimSpace(string(state)))
	}
	return nil
}

func dedicatedGPUBinds(devices []string) []containerBind {
	binds := []containerBind{
		{Source: filepath.Join(guest.GPUDriverMountPath, gpuLibraryDirectory), Target: dedicatedGPULibraryTarget, ReadOnly: true},
		{Source: filepath.Join(guest.GPUDriverMountPath, gpuToolPath), Target: gpuToolTarget, ReadOnly: true},
		{Source: filepath.Join(guest.GPUDriverMountPath, openCLDriverPath), Target: string(filepath.Separator) + openCLDriverPath, ReadOnly: true},
	}
	for _, device := range devices {
		binds = append(binds, containerBind{Source: device, Target: device, Device: true})
	}
	return binds
}

func (g *guestGPU) release(ctx context.Context) error {
	if g == nil || len(g.modules) == 0 {
		return nil
	}
	var closeErr error
	for _, card := range g.held {
		closeErr = errors.Join(closeErr, card.Close())
	}
	g.held = nil
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), guest.GPUReleaseTimeout)
	defer cancel()
	for len(g.modules) > 0 {
		last := len(g.modules) - 1
		if err := unloadModule(ctx, g.modules[last]); err != nil {
			return errors.Join(closeErr, err)
		}
		g.modules = g.modules[:last]
	}
	return closeErr
}

func unloadModule(ctx context.Context, name string) error {
	for {
		err := unix.DeleteModule(name, unix.O_NONBLOCK)
		if err == nil {
			return nil
		}
		if !errors.Is(err, unix.EAGAIN) && !errors.Is(err, unix.EBUSY) {
			return fmt.Errorf("unload the GPU kernel module %s: %w", name, err)
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("unload the GPU kernel module %s, which is still in use: %w", name, err)
		case <-time.After(gpuReleaseInterval):
		}
	}
}

func (p *podSupervisor) releaseGPU(ctx context.Context) {
	if err := p.gpu.release(ctx); err != nil {
		logging.Log("the GPU was not released cleanly: %v", err)
	}
}
