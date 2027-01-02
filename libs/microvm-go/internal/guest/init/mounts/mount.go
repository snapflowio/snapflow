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

package mounts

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
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	guestcontrol "github.com/snapflowio/microvm-go/internal/guest/control"
)

func MountPlatformBundles(ctx context.Context, platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	for index := range cfg.PlatformBundles {
		if err := mountPlatformBundle(ctx, platform, &cfg.PlatformBundles[index]); err != nil {
			return err
		}
	}
	return nil
}

func mountPlatformBundle(ctx context.Context, platform guestconfig.Platform, bundle *guestconfig.PlatformBundle) error {
	if !platformMountPathValid(bundle.MountPath) {
		return platformMountFailure(
			fmt.Errorf("mount path %q must be beneath %s", bundle.MountPath, guest.PlatformMountPath),
		)
	}
	if !bundle.Filesystem.Valid() {
		return platformMountFailure(fmt.Errorf("unsupported filesystem %q", bundle.Filesystem))
	}
	if err := os.MkdirAll(bundle.MountPath, MountpointMode); err != nil {
		return platformMountFailure(fmt.Errorf("create mountpoint: %w", err))
	}
	if err := MountDisk(ctx, platform, DiskMount{
		Serial: bundle.Serial, Target: bundle.MountPath, Filesystem: string(bundle.Filesystem),
		Flags: syscall.MS_RDONLY | syscall.MS_NODEV | syscall.MS_NOSUID, Timeout: BlockDeviceWaitTimeout,
	}); err != nil {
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
	if !info.Mode().IsRegular() || info.Mode()&ExecutableBits == 0 {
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
	MountReadOnly          = 1
	temporaryDirectoryMode = 0o777 | os.ModeSticky
	MountpointMode         = 0o755
	PrivateMountpointMode  = 0o700
	ExecutableBits         = 0o111
	Ext4Filesystem         = "ext4"
	BlockDeviceWaitTimeout = 5 * time.Second
	RootDeviceWaitTimeout  = 2 * time.Second
)

func MountEssentials() error {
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
	if err := MountOnce("proc", "/proc", "proc", ""); err != nil {
		return err
	}
	if err := MountOnce("sysfs", "/sys", "sysfs", ""); err != nil {
		return err
	}
	if err := MountOnce("devtmpfs", "/dev", "devtmpfs", "mode=0755"); err != nil {
		return err
	}
	for _, dir := range []string{"/dev/pts", "/dev/shm"} {
		if err := os.MkdirAll(dir, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", dir, err)
		}
	}
	if err := MountOnce("devpts", "/dev/pts", "devpts", ""); err != nil {
		return err
	}
	if err := MountOnce(TmpfsFilesystem, "/dev/shm", TmpfsFilesystem, TemporaryDirectoryOptions); err != nil {
		return err
	}
	return nil
}

func MountPodOverlay(platform guestconfig.Platform, flags uintptr) error {
	if err := os.MkdirAll(guestcontrol.PodOverlayMountPath, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the pod overlay mountpoint: %w", err)
	}
	if err := MountDisk(context.Background(), platform, DiskMount{
		Serial: guestconfig.OverlayDiskSerial, Target: guestcontrol.PodOverlayMountPath, Filesystem: Ext4Filesystem,
		Flags: flags, Timeout: RootDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount the pod overlay disk: %w", err)
	}
	return nil
}

func MountOnce(source, target, fstype, data string) error {
	if err := Mount(source, target, fstype, 0, data); err != nil && !errors.Is(err, syscall.EBUSY) {
		return err
	}
	return nil
}

func Mount(source, target, fstype string, flags uintptr, data string) error {
	if err := syscall.Mount(source, target, fstype, flags, data); err != nil {
		return fmt.Errorf("mount %s on %s as %s: %w", source, target, fstype, err)
	}
	return nil
}

func BindMount(source, target string) error {
	return Mount(source, target, "", syscall.MS_BIND|syscall.MS_REC, "")
}

const TmpfsFilesystem = "tmpfs"

const TemporaryDirectoryOptions = "mode=1777"

const OverlayUpperName = "upper"

const OverlayWorkName = "work"

const PathSeparator = "/"
