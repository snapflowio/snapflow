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
	"strings"
	"syscall"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/control"
)

const (
	resolverPath           = "etc/resolv.conf"
	unprivilegedRootfsFlag = syscall.MS_NODEV
	pathSeparator          = "/"
)

type containerFiles struct {
	hostname     string
	machineID    string
	hosts        []microvm.HostAlias
	resolver     []byte
	injectedPath string
	injected     []byte
}

func (rt *containerRuntime) prepareRootfs() error {
	for _, directory := range []string{rt.paths.lower(), rt.paths.rootfs(), rt.paths.upper(), rt.paths.work()} {
		if err := os.MkdirAll(directory, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", directory, err)
		}
	}
	if err := mountDisk(context.Background(), rt.platform, diskMount{
		serial: rt.config.ImageSerial, target: rt.paths.lower(), filesystem: string(guest.FilesystemEROFS),
		flags: mountReadOnly, timeout: blockDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount the image of container %q: %w", rt.name(), err)
	}
	var flags uintptr
	if !rt.config.Privileged {
		flags = unprivilegedRootfsFlag
	}
	options := fmt.Sprintf("lowerdir=%s,upperdir=%s,workdir=%s", rt.paths.lower(), rt.paths.upper(), rt.paths.work())
	if err := mount("overlay", rt.paths.rootfs(), "overlay", flags, options); err != nil {
		return fmt.Errorf("mount the root filesystem of container %q: %w", rt.name(), err)
	}
	if err := rt.cgroup.create(); err != nil {
		return err
	}
	enableControllers(string(rt.cgroup))
	return nil
}

func (rt *containerRuntime) withRootfs(operation func(*os.Root) error) error {
	root, err := os.OpenRoot(rt.paths.rootfs())
	if err != nil {
		return fmt.Errorf("open the root filesystem of container %q: %w", rt.name(), err)
	}
	return errors.Join(operation(root), root.Close())
}

func (rt *containerRuntime) writeFiles(files containerFiles) error {
	return rt.withRootfs(func(root *os.Root) error {
		if err := guestcontrol.WriteIdentityFiles(root, files.hostname, rt.network.hostnameAddress(), files.machineID); err != nil {
			return err
		}
		if err := guestcontrol.WriteManagedHosts(root, files.hosts); err != nil {
			return err
		}
		if len(files.resolver) > 0 {
			if err := fileio.ReplaceIn(root, resolverPath, files.resolver, fileio.SharedFile); err != nil {
				return fmt.Errorf("write resolv.conf: %w", err)
			}
		}
		if files.injectedPath == "" {
			return nil
		}
		if err := fileio.ReplaceIn(root, strings.TrimPrefix(files.injectedPath, pathSeparator), files.injected, fileio.PrivateFile); err != nil {
			return fmt.Errorf("install injected file: %w", err)
		}
		return nil
	})
}
