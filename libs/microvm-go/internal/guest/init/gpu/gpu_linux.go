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

package gpu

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
	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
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

type Device struct {
	Binds     []launcher.Bind
	Libraries string
	held      []*os.File
	modules   []string
	failures  chan error
}

func Prepare(ctx context.Context, platform guestconfig.Platform, connection microvm.GPUConnection) (*Device, error) {
	switch connection {
	case "":
		return nil, nil
	case microvm.GPUShared:
		return prepareSharedGPU(ctx, platform)
	case microvm.GPUDedicated:
		return prepareDedicatedGPU(ctx)
	default:
		return nil, fmt.Errorf("GPU connection %q is not supported by this guest", connection)
	}
}

func prepareSharedGPU(ctx context.Context, platform guestconfig.Platform) (*Device, error) {
	if err := os.MkdirAll(gpuDriverSource, mounts.MountpointMode); err != nil {
		return nil, fmt.Errorf("create the GPU driver mountpoint: %w", err)
	}
	if err := mounts.MountDisk(ctx, platform, mounts.DiskMount{
		Serial: guestconfig.GPUDriverDiskSerial, Target: gpuDriverSource, Filesystem: string(guest.FilesystemEROFS),
		Flags: syscall.MS_RDONLY | syscall.MS_NODEV | syscall.MS_NOSUID, Timeout: mounts.BlockDeviceWaitTimeout,
	}); err != nil {
		return nil, err
	}
	if err := awaitDevice(ctx, sharedGPUDevice); err != nil {
		return nil, err
	}
	if err := os.Chmod(sharedGPUDevice, gpuDeviceMode); err != nil {
		return nil, fmt.Errorf("open the GPU device to workloads: %w", err)
	}
	return &Device{
		Libraries: filepath.Join(sharedGPUDriverTarget, gpuLibraryDirectory),
		Binds: []launcher.Bind{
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

func (g *Device) Errors() <-chan error {
	if g == nil {
		return nil
	}
	return g.failures
}
