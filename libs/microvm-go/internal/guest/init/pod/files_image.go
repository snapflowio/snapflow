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
	"io/fs"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
)

func mountFilesImage(platform guestconfig.Platform, serial string) error {
	if serial == "" {
		return nil
	}
	if err := os.MkdirAll(filesImageMountPath, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create the mount point of the files image: %w", err)
	}
	if err := mounts.MountDisk(context.Background(), platform, mounts.DiskMount{
		Serial: serial, Target: filesImageMountPath, Filesystem: string(guest.FilesystemEROFS),
		Flags: mounts.MountReadOnly, Timeout: mounts.BlockDeviceWaitTimeout,
	}); err != nil {
		return fmt.Errorf("mount the files image: %w", err)
	}
	return nil
}

func copyImageFiles(directory *os.Root, mount microvm.ContainerMount) error {
	source := filepath.Join(filesImageMountPath, mount.ImageFiles.Path)
	err := filepath.WalkDir(source, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		relative, err := filepath.Rel(source, path)
		if err != nil {
			return err
		}
		name := filepath.Join(mount.Source, relative)
		if entry.IsDir() {
			return directory.MkdirAll(name, fileio.SharedDirectory)
		}
		return copyImageFile(directory, name, path, mount.Executable)
	})
	if err != nil {
		return fmt.Errorf("copy the files mounted on %s: %w", mount.Target, err)
	}
	return nil
}

func copyImageFile(directory *os.Root, name, path string, executable bool) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	info, err := file.Stat()
	if err == nil {
		err = writeMountFile(directory, name, file, executable || info.Mode()&mounts.ExecutableBits != 0)
	}
	return errors.Join(err, file.Close())
}
