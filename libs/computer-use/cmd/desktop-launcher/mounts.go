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

package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"

	"golang.org/x/sys/unix"
)

const (
	descriptorPathFormat  = "/proc/self/fd/%d"
	workloadDirectoryOpen = unix.O_PATH | unix.O_DIRECTORY | unix.O_CLOEXEC
	workloadResolve       = unix.RESOLVE_IN_ROOT | unix.RESOLVE_NO_MAGICLINKS
)

type desktopMount struct {
	source    string
	target    string
	recursive bool
	workload  bool
}

func desktopSystemMounts() []desktopMount {
	return []desktopMount{
		{source: "/proc", target: "/proc", recursive: true},
		{source: "/sys", target: "/sys", recursive: true},
		{source: "/dev", target: "/dev", recursive: true},
	}
}

func enterDesktopRoot(workloadRoot string, mounts []desktopMount) error {
	runtime.LockOSThread()
	if err := unix.Unshare(unix.CLONE_NEWNS); err != nil {
		return fmt.Errorf("create desktop mount namespace: %w", err)
	}
	if err := unix.Mount("", filesystemRoot, "", unix.MS_REC|unix.MS_PRIVATE, ""); err != nil {
		return fmt.Errorf("make desktop mounts private: %w", err)
	}
	for _, item := range mounts {
		if err := item.bind(workloadRoot); err != nil {
			return err
		}
	}
	if err := unix.Chdir(desktopExtensionRoot); err != nil {
		return fmt.Errorf("enter desktop extension root: %w", err)
	}
	if err := unix.Chroot("."); err != nil {
		return fmt.Errorf("root the desktop in its extension: %w", err)
	}
	return nil
}

func (item desktopMount) bind(workloadRoot string) error {
	target := filepath.Join(desktopExtensionRoot, item.target)
	if err := requireDirectory(target); err != nil {
		return fmt.Errorf("inspect desktop mount target %s: %w", item.target, err)
	}
	if !item.workload {
		return bindMount(item.source, target, item.recursive)
	}
	source, err := openWorkloadDirectory(workloadRoot, item.source)
	if err != nil {
		return err
	}
	return errors.Join(bindMount(fmt.Sprintf(descriptorPathFormat, source.Fd()), target, item.recursive), source.Close())
}

func bindMount(source, target string, recursive bool) error {
	flags := uintptr(unix.MS_BIND)
	if recursive {
		flags |= unix.MS_REC
	}
	if err := unix.Mount(source, target, "", flags, ""); err != nil {
		return fmt.Errorf("mount %s on %s: %w", source, target, err)
	}
	return nil
}

func openWorkloadDirectory(workloadRoot, path string) (*os.File, error) {
	relative, err := filepath.Rel(filesystemRoot, path)
	if err != nil {
		return nil, fmt.Errorf("resolve workload path %s: %w", path, err)
	}
	root, err := os.Open(workloadRoot)
	if err != nil {
		return nil, fmt.Errorf("open the workload root: %w", err)
	}
	descriptor, err := unix.Openat2(int(root.Fd()), relative, &unix.OpenHow{Flags: workloadDirectoryOpen, Resolve: workloadResolve})
	closeErr := root.Close()
	if err != nil {
		return nil, errors.Join(fmt.Errorf("open workload directory %s: %w", path, err), closeErr)
	}
	directory := os.NewFile(uintptr(descriptor), path)
	if closeErr != nil {
		return nil, errors.Join(fmt.Errorf("close the workload root: %w", closeErr), directory.Close())
	}
	return directory, nil
}
