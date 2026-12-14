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

package vm

import (
	"context"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/guestconfig"
)

type Assets struct {
	HypervisorBinary string
	KernelPath       string
	InitrdPath       string
}

func (l *Launcher) CheckBootAssets() error {
	if err := checkReadableBootAsset("kernel", l.kernelPath); err != nil {
		return err
	}
	if err := checkReadableBootAsset("initrd", l.initrdPath); err != nil {
		return err
	}
	return nil
}

func checkReadableBootAsset(label, path string) error {
	path = strings.TrimSpace(path)
	if path == "" {
		return microvm.Errorf(microvm.CodeUnavailable, operationCheckBootAsset, "microVM %s path is not configured", label)
	}
	info, err := os.Stat(path)
	if err != nil {
		return microvm.Errorf(microvm.CodeUnavailable, operationCheckBootAsset, "microVM %s is not readable: %v", label, err)
	}
	if info.IsDir() {
		return microvm.Errorf(microvm.CodeUnavailable, operationCheckBootAsset, "microVM %s path points to a directory", label)
	}
	return nil
}

func (l *Launcher) ResolveAssets(ctx context.Context) (Assets, error) {
	if err := l.CheckBootAssets(); err != nil {
		return Assets{}, err
	}
	binary, err := l.Binary(ctx)
	if err != nil {
		return Assets{}, err
	}
	return Assets{HypervisorBinary: binary, KernelPath: l.kernelPath, InitrdPath: l.initrdPath}, nil
}

func (l *Launcher) PrepareBootAssets(ctx context.Context) (microvm.Prepared, error) {
	if err := ctx.Err(); err != nil {
		return microvm.Prepared{}, err
	}
	if err := l.CheckBootAssets(); err != nil {
		return microvm.Prepared{}, err
	}
	return microvm.Prepared{KernelPath: l.kernelPath, InitrdPath: l.initrdPath}, nil
}

func (l *Launcher) bootImagePaths(assets Assets) (string, string, error) {
	if assets.KernelPath == "" || assets.InitrdPath == "" {
		if err := l.CheckBootAssets(); err != nil {
			return "", "", err
		}
		return l.kernelPath, l.initrdPath, nil
	}
	if err := checkReadableBootAsset("kernel", assets.KernelPath); err != nil {
		return "", "", err
	}
	if err := checkReadableBootAsset("initrd", assets.InitrdPath); err != nil {
		return "", "", err
	}
	return assets.KernelPath, assets.InitrdPath, nil
}

func kernelArgs(spec Spec, policy BootPolicy) string {
	args := []string{
		"reboot=k",
		"panic=1",
		"root=/dev/vda",
		"rootfstype=" + string(guest.FilesystemEROFS),
		"rootflags=ro",
		guestconfig.KernelParameter + "=" + spec.Kind.configDevicePath(),
		"i8042.noaux",
		"i8042.nomux",
		"i8042.dumbkbd",
	}
	if policy.SerialConsole {
		args = append([]string{"console=" + cloudhypervisor.SerialConsole}, args...)
	}
	return cloudhypervisor.MergeKernelArgs(
		strings.Join(args, " "),
		strings.Join(policy.Memory.KernelArgs(), " "),
	)
}
