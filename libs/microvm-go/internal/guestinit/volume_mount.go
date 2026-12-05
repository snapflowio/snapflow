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
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/configdrive"
)

func mountConfiguredVolumes(cfg *configdrive.Config) error {
	for _, volume := range cfg.VolumeMounts {
		if err := mountConfiguredVolume(volume); err != nil {
			return err
		}
	}
	return nil
}

func mountConfiguredVolume(volume configdrive.VolumeMount) error {
	device := filepath.Clean(volume.Device)
	if !strings.HasPrefix(device, virtioBlockDevicePrefix) {
		return fmt.Errorf("volume device %q is not a virtio block device", volume.Device)
	}
	target, err := pathInNewRoot(volume.Path)
	if err != nil {
		return fmt.Errorf("resolve volume mount %q: %w", volume.Path, err)
	}
	if err := waitForPath(device, blockDeviceWaitTimeout); err != nil {
		return fmt.Errorf("wait for volume %s: %w", device, err)
	}
	if err := os.MkdirAll(target, mountpointMode); err != nil {
		return fmt.Errorf("create volume mountpoint %s: %w", volume.Path, err)
	}
	flags, err := volumeMountFlags(volume.Mode)
	if err != nil {
		return err
	}
	if volume.OverlayDevice != "" {
		return fmt.Errorf("overlay-backed data volumes are not supported by guest init")
	}
	if volume.Subpath == "" {
		if err := mount(device, target, "ext4", flags, ""); err != nil {
			return fmt.Errorf("mount volume %s on %s: %w", device, volume.Path, err)
		}
		return nil
	}
	return mountVolumeSubpath(volume, device, target, flags)
}

func volumeMountFlags(mode string) (uintptr, error) {
	switch mode {
	case "", "rw":
		return 0, nil
	case "ro":
		return mountReadOnly, nil
	default:
		return 0, fmt.Errorf("unsupported volume mode %q", mode)
	}
}

func mountVolumeSubpath(volume configdrive.VolumeMount, device, target string, flags uintptr) error {
	cleanSubpath := filepath.Clean(volume.Subpath)
	if filepath.IsAbs(cleanSubpath) || cleanSubpath == "." || cleanSubpath == ".." || strings.HasPrefix(cleanSubpath, ".."+string(filepath.Separator)) {
		return fmt.Errorf("volume subpath %q must be a non-empty relative path", volume.Subpath)
	}
	volumeRoot := filepath.Join(newRoot, "run", "snapflow", "volumes", filepath.Base(device))
	if err := os.MkdirAll(volumeRoot, privateMountpointMode); err != nil {
		return fmt.Errorf("create private volume mountpoint: %w", err)
	}
	if err := mount(device, volumeRoot, "ext4", flags, ""); err != nil {
		return fmt.Errorf("mount volume %s for subpath %s: %w", device, volume.Subpath, err)
	}
	source := filepath.Join(volumeRoot, cleanSubpath)
	if !strings.HasPrefix(source, volumeRoot+string(filepath.Separator)) {
		return fmt.Errorf("volume subpath %q escapes the volume root", volume.Subpath)
	}
	if volume.Mode == "ro" {
		if info, err := os.Stat(source); err != nil || !info.IsDir() {
			return fmt.Errorf("read-only volume subpath %q must already exist", volume.Subpath)
		}
	} else if err := os.MkdirAll(source, mountpointMode); err != nil {
		return fmt.Errorf("create volume subpath %q: %w", volume.Subpath, err)
	}
	if err := bindMount(source, target); err != nil {
		return fmt.Errorf("bind volume subpath %q on %s: %w", volume.Subpath, volume.Path, err)
	}
	return nil
}
