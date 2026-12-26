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
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	gpuDriverSource     = "/run/snapflow/gpu-driver"
	gpuLibraryDirectory = "lib"
	gpuToolPath         = "bin/nvidia-smi"
	gpuToolTarget       = "/usr/bin/nvidia-smi"
	gpuDeviceMode       = 0o666
	gpuDeviceTimeout    = 15 * time.Second
	gpuDeviceInterval   = 20 * time.Millisecond

	sharedGPUDevice       = "/dev/dxg"
	sharedGPUDriverTarget = "/usr/lib/wsl"
)

type guestGPU struct {
	binds     []containerBind
	libraries string
	held      []*os.File
	modules   []string
	failures  chan error
}

func prepareGPU(ctx context.Context, connection microvm.GPUConnection) (*guestGPU, error) {
	switch connection {
	case "":
		return nil, nil
	case microvm.GPUShared:
		return prepareSharedGPU(ctx)
	case microvm.GPUDedicated:
		return prepareDedicatedGPU(ctx)
	default:
		return nil, fmt.Errorf("GPU connection %q is not supported by this guest", connection)
	}
}

func prepareSharedGPU(ctx context.Context) (*guestGPU, error) {
	device, err := resolveDiskContext(ctx, guestconfig.GPUDriverDiskSerial, blockDeviceWaitTimeout)
	if err != nil {
		return nil, fmt.Errorf("wait for the GPU driver disk: %w", err)
	}
	if err := os.MkdirAll(gpuDriverSource, mountpointMode); err != nil {
		return nil, fmt.Errorf("create the GPU driver mountpoint: %w", err)
	}
	flags := uintptr(syscall.MS_RDONLY | syscall.MS_NODEV | syscall.MS_NOSUID)
	if err := mount(device, gpuDriverSource, string(guest.FilesystemEROFS), flags, ""); err != nil {
		return nil, err
	}
	if err := awaitDevice(ctx, sharedGPUDevice); err != nil {
		return nil, err
	}
	if err := os.Chmod(sharedGPUDevice, gpuDeviceMode); err != nil {
		return nil, fmt.Errorf("open the GPU device to workloads: %w", err)
	}
	return &guestGPU{
		libraries: filepath.Join(sharedGPUDriverTarget, gpuLibraryDirectory),
		binds: []containerBind{
			{Source: gpuDriverSource, Target: sharedGPUDriverTarget, ReadOnly: true},
			{Source: filepath.Join(gpuDriverSource, gpuToolPath), Target: gpuToolTarget, ReadOnly: true},
			{Source: sharedGPUDevice, Target: sharedGPUDevice, Device: true},
		},
	}, nil
}

func awaitDevice(ctx context.Context, path string) error {
	ctx, cancel := context.WithTimeout(ctx, gpuDeviceTimeout)
	defer cancel()
	for {
		_, err := os.Stat(path)
		if !errors.Is(err, os.ErrNotExist) {
			return err
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("the GPU device %s did not appear within %s", path, gpuDeviceTimeout)
		case <-time.After(gpuDeviceInterval):
		}
	}
}

func (rt *containerRuntime) attachGPU(gpu *guestGPU) {
	rt.gpuLibraries = gpu.libraries
	rt.binds = append(rt.binds, gpu.binds...)
}

func (g *guestGPU) Errors() <-chan error {
	if g == nil {
		return nil
	}
	return g.failures
}
