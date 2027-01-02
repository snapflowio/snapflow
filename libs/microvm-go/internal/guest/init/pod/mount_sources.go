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
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/docker"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
	"github.com/snapflowio/microvm-go/internal/guest/init/volume"
)

func (rt *containerRuntime) prepareMounts(mounts []microvm.ContainerMount, volumes []guestconfig.VolumeMount) error {
	binds, err := containerVolumes(mounts, volumes)
	if err != nil {
		return err
	}
	if err := volume.DiscardInterruptedSeeds(binds); err != nil {
		return err
	}
	if err := prepareDataDirectories(mounts, volumes); err != nil {
		return err
	}
	if err := rt.prepareVolumeBinds(binds); err != nil {
		return err
	}
	if err := rt.prepareFileBinds(mounts); err != nil {
		return err
	}
	slices.SortStableFunc(rt.binds, func(left, right launcher.Bind) int {
		return strings.Compare(left.Target, right.Target)
	})
	return nil
}

func containerVolumes(mounts []microvm.ContainerMount, volumes []guestconfig.VolumeMount) ([]guestconfig.VolumeMount, error) {
	binds := make([]guestconfig.VolumeMount, 0, len(volumes)+len(mounts))
	var data *guestconfig.VolumeMount
	for index := range volumes {
		if volumes[index].Path == guest.ServiceDataVolumePath {
			data = &volumes[index]
			continue
		}
		binds = append(binds, volumes[index])
	}
	for _, mount := range mounts {
		if mount.Kind != microvm.ContainerMountDataVolume {
			continue
		}
		if data == nil {
			return nil, fmt.Errorf("the data volume mount on %s needs the service data volume", mount.Target)
		}
		mode := guestconfig.VolumeReadWrite
		if mount.ReadOnly {
			mode = guestconfig.VolumeReadOnly
		}
		binds = append(binds, guestconfig.VolumeMount{Serial: data.Serial, Path: mount.Target, Subpath: mount.Source, Mode: mode})
	}
	return binds, nil
}

func prepareDataDirectories(mounts []microvm.ContainerMount, volumes []guestconfig.VolumeMount) error {
	source, found := volumeMountSource(volumes, guest.ServiceDataVolumePath)
	if !found {
		return nil
	}
	dataVolume, err := os.OpenRoot(source)
	if err != nil {
		return fmt.Errorf("open the data volume: %w", err)
	}
	for _, mount := range mounts {
		if mount.Kind == microvm.ContainerMountDataVolume {
			err = errors.Join(err, deliverMountFiles(dataVolume, mount))
		}
	}
	return errors.Join(err, dataVolume.Close())
}

func deliverMountFiles(dataVolume *os.Root, mount microvm.ContainerMount) error {
	var contents any = mount.Files
	if mount.ImageFiles != nil {
		contents = mount.ImageFiles
	} else if len(mount.Files) == 0 {
		return writeMountFiles(dataVolume, mount)
	}
	encoded, err := json.Marshal(contents)
	if err != nil {
		return fmt.Errorf("encode the files mounted on %s: %w", mount.Target, err)
	}
	digest := sha256.Sum256(encoded)
	marker := volume.Marker(volume.FilesPrefix, mount.Source)
	delivered, err := dataVolume.ReadFile(marker)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("read which files are mounted on %s: %w", mount.Target, err)
	}
	if bytes.Equal(delivered, digest[:]) {
		return nil
	}
	if err := errors.Join(writeMountFiles(dataVolume, mount), volume.Sync(dataVolume)); err != nil {
		return err
	}
	if err := dataVolume.WriteFile(marker, digest[:], fileio.PrivateFile); err != nil {
		return fmt.Errorf("record which files are mounted on %s: %w", mount.Target, err)
	}
	return nil
}

func writeMountFiles(directory *os.Root, mount microvm.ContainerMount) error {
	if mount.ImageFiles != nil {
		return copyImageFiles(directory, mount)
	}
	if mount.Kind == microvm.ContainerMountFile {
		return writeMountFile(directory, mount.Source, strings.NewReader(mount.Content), mount.Executable)
	}
	if err := directory.MkdirAll(mount.Source, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create the directory mounted on %s: %w", mount.Target, err)
	}
	for _, file := range mount.Files {
		name := filepath.Join(mount.Source, file.Path)
		if err := directory.MkdirAll(filepath.Dir(name), fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create the directory of %s in %s: %w", file.Path, mount.Target, err)
		}
		if err := writeMountFile(directory, name, strings.NewReader(file.Content), file.Executable); err != nil {
			return fmt.Errorf("write %s in %s: %w", file.Path, mount.Target, err)
		}
	}
	return nil
}

func writeMountFile(directory *os.Root, name string, content io.Reader, executable bool) error {
	mode := os.FileMode(fileio.SharedFile)
	if executable {
		mode = fileio.SharedExecutable
	}
	file, err := directory.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, mode)
	if err != nil {
		return err
	}
	_, err = io.Copy(file, content)
	return errors.Join(err, file.Chmod(mode), file.Close())
}

func (rt *containerRuntime) prepareFileBinds(mounts []microvm.ContainerMount) error {
	for index, mount := range mounts {
		var source string
		var err error
		switch mount.Kind {
		case microvm.ContainerMountFile, microvm.ContainerMountDirectory:
			source, err = mountContentSource(rt.paths.file(index), mount)
		case microvm.ContainerMountTmpfs:
		case microvm.ContainerMountDockerSocket:
			source = docker.SocketPath
		default:
			continue
		}
		if err != nil {
			return err
		}
		rt.binds = append(rt.binds, launcher.Bind{Source: source, Target: mount.Target, ReadOnly: mount.ReadOnly})
	}
	return nil
}

func mountContentSource(location string, mount microvm.ContainerMount) (string, error) {
	if mount.ImageFiles != nil && mount.ReadOnly && !mount.Executable {
		return filepath.Join(filesImageMountPath, mount.ImageFiles.Path), nil
	}
	if err := os.RemoveAll(location); err != nil {
		return "", fmt.Errorf("clear the files mounted on %s: %w", mount.Target, err)
	}
	parent, name := filepath.Split(location)
	if err := os.MkdirAll(parent, mounts.MountpointMode); err != nil {
		return "", fmt.Errorf("create the files mounted on %s: %w", mount.Target, err)
	}
	directory, err := os.OpenRoot(parent)
	if err != nil {
		return "", fmt.Errorf("open the files mounted on %s: %w", mount.Target, err)
	}
	mount.Source = name
	return location, errors.Join(writeMountFiles(directory, mount), directory.Close())
}
