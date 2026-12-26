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
	"strings"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/blockdevice"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
)

func mountPlatformBundles(ctx context.Context, cfg *guestconfig.Boot) error {
	for index := range cfg.PlatformBundles {
		if err := mountPlatformBundle(ctx, &cfg.PlatformBundles[index]); err != nil {
			return err
		}
	}
	return nil
}

func mountPlatformBundle(ctx context.Context, bundle *guestconfig.PlatformBundle) error {
	if !platformMountPathValid(bundle.MountPath) {
		return platformMountFailure(
			fmt.Errorf("mount path %q must be beneath %s", bundle.MountPath, guest.PlatformMountPath),
		)
	}
	if !bundle.Filesystem.Valid() {
		return platformMountFailure(fmt.Errorf("unsupported filesystem %q", bundle.Filesystem))
	}
	device, err := resolveDiskContext(ctx, bundle.Serial, blockDeviceWaitTimeout)
	if err != nil {
		return platformMountFailure(err)
	}
	if err := os.MkdirAll(bundle.MountPath, mountpointMode); err != nil {
		return platformMountFailure(fmt.Errorf("create mountpoint: %w", err))
	}
	flags := uintptr(syscall.MS_RDONLY | syscall.MS_NODEV | syscall.MS_NOSUID)
	if err := mount(device, bundle.MountPath, string(bundle.Filesystem), flags, ""); err != nil {
		return platformMountFailure(fmt.Errorf("mount bundle %q: %w", bundle.Name, err))
	}
	for _, component := range bundle.Components {
		if err := validatePlatformComponent(bundle.MountPath, component); err != nil {
			return err
		}
	}
	return nil
}

func validatePlatformComponent(mountPath string, component guest.Manifest) error {
	if err := guest.ValidateManifest(component); err != nil {
		return guest.NewFailure(
			guest.FailurePlatformComponentNotFound,
			fmt.Sprintf("platform component %q has invalid metadata", component.Name),
			err,
		)
	}
	if !strings.HasPrefix(component.GuestPath, mountPath+string(filepath.Separator)) {
		return guest.NewFailure(
			guest.FailurePlatformComponentNotFound,
			fmt.Sprintf("platform component %q escapes the protected bundle mount", component.Name),
			nil,
		)
	}
	info, err := os.Stat(component.GuestPath)
	if err != nil {
		return guest.NewFailure(
			guest.FailurePlatformComponentNotFound,
			fmt.Sprintf("platform component %q is unavailable", component.Name),
			err,
		)
	}
	if !info.Mode().IsRegular() || info.Mode()&executableBits == 0 {
		return guest.NewFailure(
			guest.FailurePlatformComponentNotExec,
			fmt.Sprintf("platform component %q is not an executable regular file", component.Name),
			nil,
		)
	}
	return nil
}

func platformMountPathValid(path string) bool {
	if !filepath.IsAbs(path) || filepath.Clean(path) != path || path == guest.PlatformMountPath {
		return false
	}
	relative, err := filepath.Rel(guest.PlatformMountPath, path)
	return err == nil && relative != "." && relative != ".." &&
		!strings.HasPrefix(relative, ".."+string(filepath.Separator))
}

func platformMountFailure(cause error) error {
	return guest.NewFailure(
		guest.FailurePlatformBundleMount,
		"platform bundle could not be mounted",
		cause,
	)
}

const (
	mountReadOnly          = 1
	temporaryDirectoryMode = 0o777 | os.ModeSticky
	mountpointMode         = 0o755
	privateMountpointMode  = 0o700
	executableBits         = 0o111
	blockDeviceWaitTimeout = 5 * time.Second
	rootDeviceWaitTimeout  = 2 * time.Second
)

func mountEssentials() error {
	for _, dir := range []string{"/proc", "/sys", "/dev", "/run", "/mnt"} {
		if err := os.MkdirAll(dir, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", dir, err)
		}
	}
	if err := os.MkdirAll("/tmp", temporaryDirectoryMode); err != nil {
		return fmt.Errorf("create /tmp: %w", err)
	}
	if err := os.Chmod("/tmp", temporaryDirectoryMode); err != nil {
		return fmt.Errorf("set /tmp permissions: %w", err)
	}
	if err := mountOnce("proc", "/proc", "proc", ""); err != nil {
		return err
	}
	if err := mountOnce("sysfs", "/sys", "sysfs", ""); err != nil {
		return err
	}
	if err := mountOnce("devtmpfs", "/dev", "devtmpfs", "mode=0755"); err != nil {
		return err
	}
	for _, dir := range []string{"/dev/pts", "/dev/shm"} {
		if err := os.MkdirAll(dir, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", dir, err)
		}
	}
	if err := mountOnce("devpts", "/dev/pts", "devpts", ""); err != nil {
		return err
	}
	if err := mountOnce(tmpfsFilesystem, "/dev/shm", tmpfsFilesystem, temporaryDirectoryOptions); err != nil {
		return err
	}
	return nil
}

func mountPodOverlay(flags uintptr) error {
	device, err := resolveDisk(guestconfig.OverlayDiskSerial, rootDeviceWaitTimeout)
	if err != nil {
		return fmt.Errorf("wait for the pod overlay disk: %w", err)
	}
	if err := os.MkdirAll(guestcontrol.PodOverlayMountPath, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the pod overlay mountpoint: %w", err)
	}
	if err := mount(device, guestcontrol.PodOverlayMountPath, "ext4", flags, ""); err != nil {
		return fmt.Errorf("mount the pod overlay disk: %w", err)
	}
	return nil
}

func mountOnce(source, target, fstype, data string) error {
	if err := mount(source, target, fstype, 0, data); err != nil && !errors.Is(err, syscall.EBUSY) {
		return err
	}
	return nil
}

func mount(source, target, fstype string, flags uintptr, data string) error {
	if err := syscall.Mount(source, target, fstype, flags, data); err != nil {
		return fmt.Errorf("mount %s on %s as %s: %w", source, target, fstype, err)
	}
	return nil
}

func bindMount(source, target string) error {
	return mount(source, target, "", syscall.MS_BIND|syscall.MS_REC, "")
}

func resolveDisk(serial string, timeout time.Duration) (string, error) {
	return resolveDiskContext(context.Background(), serial, timeout)
}

func resolveDiskContext(ctx context.Context, serial string, timeout time.Duration) (string, error) {
	waitContext, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	return blockdevice.Resolve(waitContext, serial)
}
