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

package volume

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path"
	"strings"

	"github.com/containerd/continuity/fs"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"golang.org/x/sys/unix"
)

const (
	volumeLostAndFound        = "lost+found"
	volumeInternalPrefix      = ".snapflow-"
	volumeSeedPrefix          = volumeInternalPrefix + "seed-"
	FilesPrefix               = volumeInternalPrefix + "files-"
	volumeEmptinessBatchSize  = 8
	shadowedDirectoryPathForm = "/proc/self/fd/%d/."
	volumeMountRoot           = "/run/snapflow/volumes"
)

type Seed struct {
	directory *os.File
}

func OpenSeed(root *os.Root, target string) (*Seed, error) {
	info, err := root.Lstat(target)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("inspect image directory %s: %w", target, err)
	}
	if !info.IsDir() {
		return nil, nil
	}
	directory, err := root.Open(target)
	if err != nil {
		return nil, fmt.Errorf("open image directory %s: %w", target, err)
	}
	return &Seed{directory: directory}, nil
}

func (seed *Seed) Populate(volume guestconfig.VolumeMount, target string) error {
	empty, err := DirectoryEmpty(target)
	if err != nil || !empty {
		return err
	}
	if err := withVolumeRoot(volume.Serial, func(root *os.Root) error {
		marker := Marker(volumeSeedPrefix, volume.Subpath)
		if err := errors.Join(root.WriteFile(marker, nil, fileio.PrivateFile), Sync(root)); err != nil {
			return err
		}
		source := fmt.Sprintf(shadowedDirectoryPathForm, seed.directory.Fd())
		if err := errors.Join(fs.CopyDir(target, source), Sync(root)); err != nil {
			return err
		}
		return errors.Join(root.Remove(marker), Sync(root))
	}); err != nil {
		return fmt.Errorf("seed volume %s from the image directory: %w", volume.Path, err)
	}
	logging.Log("seeded empty volume %s from the image directory", volume.Path)
	return nil
}

func DiscardInterruptedSeeds(volumes []guestconfig.VolumeMount) error {
	for _, volume := range volumes {
		if volume.Mode == guestconfig.VolumeReadOnly {
			continue
		}
		if err := withVolumeRoot(volume.Serial, func(root *os.Root) error { return discardInterruptedSeed(root, volume) }); err != nil {
			return fmt.Errorf("discard the interrupted seed of volume %s: %w", volume.Path, err)
		}
	}
	return nil
}

func discardInterruptedSeed(root *os.Root, volume guestconfig.VolumeMount) error {
	marker := Marker(volumeSeedPrefix, volume.Subpath)
	if _, err := root.Lstat(marker); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	directory := path.Clean(volume.Subpath)
	names, err := directoryNames(root, directory)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	for _, name := range names {
		if internalVolumeEntry(name) {
			continue
		}
		if err := root.RemoveAll(path.Join(directory, name)); err != nil {
			return err
		}
	}
	logging.Log("cleared volume %s because filling it from the image was interrupted", volume.Path)
	return errors.Join(Sync(root), root.Remove(marker))
}

func withVolumeRoot(serial string, operation func(*os.Root) error) error {
	root, err := os.OpenRoot(MountPath(serial))
	if err != nil {
		return err
	}
	return errors.Join(operation(root), root.Close())
}

func Marker(prefix, subpath string) string {
	digest := sha256.Sum256([]byte(path.Clean(subpath)))
	return prefix + hex.EncodeToString(digest[:])
}

func internalVolumeEntry(name string) bool {
	return name == volumeLostAndFound || strings.HasPrefix(name, volumeInternalPrefix)
}

func Sync(root *os.Root) error {
	directory, err := root.Open(archiveRootEntry)
	if err != nil {
		return err
	}
	return errors.Join(unix.Syncfs(int(directory.Fd())), directory.Close())
}

func (seed *Seed) Close() {
	if err := seed.directory.Close(); err != nil {
		logging.Log("close image directory handle: %v", err)
	}
}

func DirectoryEmpty(path string) (empty bool, returnErr error) {
	directory, err := os.Open(path)
	if err != nil {
		return false, fmt.Errorf("open volume %s: %w", path, err)
	}
	defer func() {
		if err := directory.Close(); err != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("close volume %s: %w", path, err))
		}
	}()
	for {
		names, err := directory.Readdirnames(volumeEmptinessBatchSize)
		for _, name := range names {
			if !internalVolumeEntry(name) {
				return false, nil
			}
		}
		if errors.Is(err, io.EOF) {
			return true, nil
		}
		if err != nil {
			return false, fmt.Errorf("read volume %s: %w", path, err)
		}
	}
}

func MountPath(serial string) string {
	return path.Join(volumeMountRoot, serial)
}
