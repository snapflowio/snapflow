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

package launcher

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"golang.org/x/sys/unix"
)

const (
	containerOldRoot    = "/.snapflow-old-root"
	containerBaseName   = "base"
	containerProcFlags  = unix.MS_NOSUID | unix.MS_NODEV | unix.MS_NOEXEC
	containerDevFlags   = unix.MS_NOSUID | unix.MS_NODEV
	containerDevOptions = "mode=755,size=65536k"
	containerPtsOptions = "newinstance,ptmxmode=0666,mode=0620,gid=5"

	containerShmOptionForm = "mode=1777,size=%d"
	gpuShmOptions          = "mode=1777,size=50%"
	defaultShmSizeBytes    = 64 << 20
	placeholderFileMode    = 0o600
)

func containerDeviceNodes() []string {
	return []string{"null", "zero", "full", "random", "urandom", "tty"}
}

func containerDeviceLinks() map[string]string {
	return map[string]string{
		"fd": "/proc/self/fd", "stdin": "/proc/self/fd/0", "stdout": "/proc/self/fd/1",
		"stderr": "/proc/self/fd/2", "ptmx": "pts/ptmx",
	}
}

func maskedPaths() []string {
	return []string{
		"/proc/asound", "/proc/acpi", "/proc/interrupts", "/proc/kcore", "/proc/keys", "/proc/latency_stats",
		"/proc/timer_list", "/proc/timer_stats", "/proc/sched_debug", "/proc/scsi", "/sys/firmware",
		"/sys/devices/virtual/powercap",
	}
}

func readOnlyPaths() []string {
	return []string{"/proc/bus", "/proc/fs", "/proc/irq", "/proc/sys", "/proc/sysrq-trigger"}
}

func enterContainerRoot(spec ContainerSpec) error {
	if err := unix.Mount("", "/", "", unix.MS_REC|unix.MS_PRIVATE, ""); err != nil {
		return fmt.Errorf("make the container mounts private: %w", err)
	}
	base := filepath.Join(filepath.Dir(spec.Rootfs), containerBaseName)
	if err := os.MkdirAll(base, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the guest base bind point: %w", err)
	}
	if err := unix.Mount("/", base, "", unix.MS_BIND|unix.MS_REC, ""); err != nil {
		return fmt.Errorf("bind the guest base root: %w", err)
	}
	if err := unix.Chdir(base); err != nil {
		return fmt.Errorf("enter the guest base bind: %w", err)
	}
	if err := unix.Mount(".", "/", "", unix.MS_MOVE, ""); err != nil {
		return fmt.Errorf("move the guest base over the root of the mount namespace: %w", err)
	}
	if err := unix.Chroot("."); err != nil {
		return fmt.Errorf("root the container launcher on the base bind: %w", err)
	}
	if err := pivotIntoRootfs(spec.Rootfs); err != nil {
		return err
	}
	if err := mountContainerSystem(spec.Launch.Security.Privileged, shmOptions(spec)); err != nil {
		return err
	}
	for _, bind := range spec.Binds {
		if err := bindIntoContainer(bind, spec.Launch.Security.Privileged); err != nil {
			return err
		}
	}
	if err := unix.Unmount(containerOldRoot, unix.MNT_DETACH); err != nil {
		return fmt.Errorf("detach the guest base: %w", err)
	}
	return os.Remove(containerOldRoot)
}

func pivotIntoRootfs(rootfs string) error {
	oldRoot := filepath.Join(rootfs, containerOldRoot)
	if err := os.MkdirAll(oldRoot, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the old root mount point: %w", err)
	}
	if err := unix.PivotRoot(rootfs, oldRoot); err != nil {
		return fmt.Errorf("pivot into the container root: %w", err)
	}
	if err := unix.Chdir("/"); err != nil {
		return fmt.Errorf("enter the container root: %w", err)
	}
	return nil
}

func mountContainerSystem(privileged bool, shmOptions string) error {
	readOnly := uintptr(unix.MS_RDONLY)
	if privileged {
		readOnly = 0
	}
	if err := mountAt("proc", "/proc", "proc", containerProcFlags, ""); err != nil {
		return err
	}
	if err := mountContainerDevices(privileged, shmOptions); err != nil {
		return err
	}
	if err := mountAt("sysfs", "/sys", "sysfs", containerProcFlags|readOnly, ""); err != nil {
		return err
	}
	return mountAt("cgroup2", cgroup.Root, "cgroup2", containerProcFlags|readOnly, "")
}

func mountContainerDevices(privileged bool, shmOptions string) error {
	if privileged {
		if err := mountAt(filepath.Join(containerOldRoot, "dev"), "/dev", "", unix.MS_BIND|unix.MS_REC, ""); err != nil {
			return err
		}
	} else if err := populateMinimalDevices(); err != nil {
		return err
	}
	if err := mountAt("devpts", "/dev/pts", "devpts", unix.MS_NOSUID|unix.MS_NOEXEC, containerPtsOptions); err != nil {
		return err
	}
	if privileged {
		if err := mountAt("/dev/pts/ptmx", "/dev/ptmx", "", unix.MS_BIND, ""); err != nil {
			return err
		}
	}
	return mountAt("shm", "/dev/shm", mounts.TmpfsFilesystem, containerProcFlags, shmOptions)
}

func shmOptions(spec ContainerSpec) string {
	switch {
	case spec.ShmSizeBytes > 0:
		return fmt.Sprintf(containerShmOptionForm, spec.ShmSizeBytes)
	case spec.GPU:
		return gpuShmOptions
	default:
		return fmt.Sprintf(containerShmOptionForm, defaultShmSizeBytes)
	}
}

func populateMinimalDevices() error {
	if err := mountAt(mounts.TmpfsFilesystem, "/dev", mounts.TmpfsFilesystem, containerDevFlags, containerDevOptions); err != nil {
		return err
	}
	for _, node := range containerDeviceNodes() {
		target := filepath.Join("/dev", node)
		if err := createMountPoint(target, false); err != nil {
			return err
		}
		if err := mountAt(filepath.Join(containerOldRoot, "dev", node), target, "", unix.MS_BIND, ""); err != nil {
			return err
		}
	}
	for name, target := range containerDeviceLinks() {
		if err := os.Symlink(target, filepath.Join("/dev", name)); err != nil {
			return fmt.Errorf("create device link %s: %w", name, err)
		}
	}
	return nil
}

func bindIntoContainer(bind Bind, privileged bool) error {
	if bind.Source == "" {
		return mountTemporaryDirectory(bind)
	}
	source := filepath.Join(containerOldRoot, bind.Source)
	info, err := os.Stat(source)
	if err != nil {
		return fmt.Errorf("inspect mount source %s: %w", bind.Source, err)
	}
	if err := createMountPoint(bind.Target, info.IsDir()); err != nil {
		return err
	}
	if err := mountAt(source, bind.Target, "", unix.MS_BIND|unix.MS_REC, ""); err != nil {
		return err
	}
	if bind.Device {
		return nil
	}
	flags := uintptr(unix.MS_BIND | unix.MS_REMOUNT)
	if !privileged {
		flags |= containerDevFlags
	}
	if bind.ReadOnly {
		flags |= unix.MS_RDONLY
	}
	if err := unix.Mount("", bind.Target, "", flags, ""); err != nil {
		return fmt.Errorf("restrict mount %s: %w", bind.Target, err)
	}
	return nil
}

func mountTemporaryDirectory(bind Bind) error {
	if err := createMountPoint(bind.Target, true); err != nil {
		return err
	}
	flags := uintptr(unix.MS_NOSUID | unix.MS_NODEV)
	if bind.ReadOnly {
		flags |= unix.MS_RDONLY
	}
	return mountAt(mounts.TmpfsFilesystem, bind.Target, mounts.TmpfsFilesystem, flags, mounts.TemporaryDirectoryOptions)
}

func maskKernelPaths() error {
	for _, path := range maskedPaths() {
		if err := maskPath(path); err != nil {
			return err
		}
	}
	for _, path := range readOnlyPaths() {
		if err := remountReadOnly(path); err != nil {
			return err
		}
	}
	return nil
}

func maskPath(path string) error {
	info, err := os.Stat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect masked path %s: %w", path, err)
	}
	if info.IsDir() {
		return mountAt(mounts.TmpfsFilesystem, path, mounts.TmpfsFilesystem, unix.MS_RDONLY, "")
	}
	return mountAt(nullDevicePath, path, "", unix.MS_BIND, "")
}

func remountReadOnly(path string) error {
	if _, err := os.Stat(path); errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err := mountAt(path, path, "", unix.MS_BIND|unix.MS_REC, ""); err != nil {
		return err
	}
	if err := unix.Mount("", path, "", unix.MS_BIND|unix.MS_REMOUNT|unix.MS_RDONLY|containerProcFlags, ""); err != nil {
		return fmt.Errorf("make %s read-only: %w", path, err)
	}
	return nil
}

func mountAt(source, target, fstype string, flags uintptr, data string) error {
	if err := os.MkdirAll(target, fileio.SharedDirectory); err != nil && !errors.Is(err, unix.ENOTDIR) {
		return fmt.Errorf("create mount point %s: %w", target, err)
	}
	if err := unix.Mount(source, target, fstype, flags, data); err != nil {
		return fmt.Errorf("mount %s on %s: %w", source, target, err)
	}
	return nil
}

func createMountPoint(target string, directory bool) error {
	if directory {
		if err := os.MkdirAll(target, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create mount point %s: %w", target, err)
		}
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(target), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create mount point directory for %s: %w", target, err)
	}
	file, err := os.OpenFile(target, os.O_CREATE|os.O_WRONLY, placeholderFileMode)
	if err != nil {
		return fmt.Errorf("create mount point %s: %w", target, err)
	}
	return file.Close()
}

func procNamespacePath(pid int, namespace string) string {
	return filepath.Join("/proc", strconv.Itoa(pid), "ns", namespace)
}
