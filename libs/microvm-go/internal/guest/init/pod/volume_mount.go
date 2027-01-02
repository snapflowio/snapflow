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

package pod

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"github.com/snapflowio/microvm-go/internal/guest/init/volume"
	"golang.org/x/sys/unix"
)

const ext4DiscardOption = "discard"

func MountConfiguredVolumes(platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	for _, configured := range cfg.VolumeMounts {
		if err := mountConfiguredVolume(platform, configured); err != nil {
			return err
		}
	}
	return nil
}

func mountConfiguredVolume(platform guestconfig.Platform, configured guestconfig.VolumeMount) error {
	if err := validateVolumePath(configured.Path); err != nil {
		return err
	}
	flags, err := volumeMountFlags(configured.Mode)
	if err != nil {
		return err
	}
	target := volume.MountPath(configured.Serial)
	if err := os.MkdirAll(target, mounts.PrivateMountpointMode); err != nil {
		return fmt.Errorf("create volume mountpoint %s: %w", target, err)
	}
	if err := mounts.MountDisk(context.Background(), platform, mounts.DiskMount{
		Serial: configured.Serial, Target: target, Filesystem: mounts.Ext4Filesystem,
		Flags: flags, Options: volumeMountOptions(configured.Serial), Timeout: mounts.BlockDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount volume %s: %w", configured.Serial, err)
	}
	if configured.Path == guest.ServiceDataVolumePath && flags&mounts.MountReadOnly == 0 {
		if err := reclaimAbandonedRestores(target); err != nil {
			logging.Log("reclaim the space of an abandoned restore on volume %s: %v", configured.Serial, err)
		}
	}
	return nil
}

func reclaimAbandonedRestores(mountpoint string) error {
	dataVolume, err := os.OpenRoot(mountpoint)
	if err != nil {
		return fmt.Errorf("open the data volume: %w", err)
	}
	return errors.Join(volume.DiscardAbandonedRestores(dataVolume), dataVolume.Close())
}

func volumeMountOptions(serial string) string {
	if serial == guestconfig.BuilderStateDiskSerial {
		return ext4DiscardOption
	}
	return ""
}

func validateVolumePath(path string) error {
	clean := filepath.Clean(path)
	if !filepath.IsAbs(path) || clean != path || clean == mounts.PathSeparator {
		return fmt.Errorf("volume mount path %q must be a clean absolute non-root path", path)
	}
	return nil
}

func volumeMountFlags(mode string) (uintptr, error) {
	switch mode {
	case "", guestconfig.VolumeReadWrite:
		return 0, nil
	case guestconfig.VolumeReadOnly:
		return mounts.MountReadOnly, nil
	default:
		return 0, fmt.Errorf("unsupported volume mode %q", mode)
	}
}

func (rt *containerRuntime) prepareVolumeBinds(volumes []guestconfig.VolumeMount) error {
	for index, configured := range volumes {
		source := volume.MountPath(configured.Serial)
		if configured.Subpath != "" {
			bound, err := rt.bindVolumeSubpath(index, configured)
			if err != nil {
				return err
			}
			source = bound
		}
		if configured.Mode != guestconfig.VolumeReadOnly {
			if err := rt.seedVolume(configured, source); err != nil {
				return err
			}
		}
		rt.binds = append(rt.binds, launcher.Bind{Source: source, Target: configured.Path, ReadOnly: configured.Mode == guestconfig.VolumeReadOnly})
	}
	return nil
}

func (rt *containerRuntime) rebindVolumes(volumes []guestconfig.VolumeMount) error {
	binds, err := containerVolumes(rt.config.Mounts, volumes)
	if err != nil {
		return err
	}
	for index, configured := range binds {
		if configured.Subpath == "" {
			continue
		}
		if err := unix.Unmount(rt.paths.mount(index), unix.MNT_DETACH|unix.UMOUNT_NOFOLLOW); err != nil {
			return fmt.Errorf("unmount volume subpath %q: %w", configured.Subpath, err)
		}
		if _, err := rt.bindVolumeSubpath(index, configured); err != nil {
			return err
		}
	}
	return nil
}

func (rt *containerRuntime) seedVolume(configured guestconfig.VolumeMount, source string) error {
	return rt.withRootfs(func(root *os.Root) error {
		seed, err := volume.OpenSeed(root, strings.TrimPrefix(configured.Path, mounts.PathSeparator))
		if err != nil {
			return err
		}
		if seed == nil {
			empty, err := volume.DirectoryEmpty(source)
			if empty {
				rt.newVolumes = append(rt.newVolumes, configured.Path)
			}
			return err
		}
		defer seed.Close()
		return seed.Populate(configured, source)
	})
}

func (rt *containerRuntime) bindVolumeSubpath(index int, configured guestconfig.VolumeMount) (string, error) {
	cleanSubpath := filepath.Clean(configured.Subpath)
	if filepath.IsAbs(cleanSubpath) || cleanSubpath == "." || cleanSubpath == ".." || strings.HasPrefix(cleanSubpath, ".."+string(filepath.Separator)) {
		return "", fmt.Errorf("volume subpath %q must be a non-empty relative path", configured.Subpath)
	}
	root, err := os.OpenRoot(volume.MountPath(configured.Serial))
	if err != nil {
		return "", fmt.Errorf("open volume root for subpath %q: %w", configured.Subpath, err)
	}
	defer closeVolumeHandle(root, configured.Subpath)
	if configured.Mode == guestconfig.VolumeReadOnly {
		if info, err := root.Stat(cleanSubpath); err != nil || !info.IsDir() {
			return "", fmt.Errorf("read-only volume subpath %q must already exist", configured.Subpath)
		}
	} else if err := root.MkdirAll(cleanSubpath, mounts.MountpointMode); err != nil {
		return "", fmt.Errorf("create volume subpath %q: %w", configured.Subpath, err)
	}
	source, err := root.Open(cleanSubpath)
	if err != nil {
		return "", fmt.Errorf("open volume subpath %q: %w", configured.Subpath, err)
	}
	defer closeVolumeHandle(source, configured.Subpath)
	target := rt.paths.mount(index)
	if err := os.MkdirAll(target, mounts.PrivateMountpointMode); err != nil {
		return "", fmt.Errorf("create volume subpath mountpoint: %w", err)
	}
	if err := mounts.BindMount(fmt.Sprintf("/proc/self/fd/%d", source.Fd()), target); err != nil {
		return "", fmt.Errorf("bind volume subpath %q: %w", configured.Subpath, err)
	}
	return target, nil
}

func closeVolumeHandle(handle io.Closer, subpath string) {
	if err := handle.Close(); err != nil {
		logging.Log("close volume subpath %q handle: %v", subpath, err)
	}
}

func volumeMountSource(volumes []guestconfig.VolumeMount, mountPath string) (string, bool) {
	for _, configured := range volumes {
		if configured.Path == mountPath {
			return volume.MountPath(configured.Serial), true
		}
	}
	return "", false
}
