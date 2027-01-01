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

package guestcontrol

import (
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/fs/fsfreeze"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

type pathFilesystemQuiescer struct {
	path             string
	separateFromRoot bool
	file             *os.File
}

var _ filesystemQuiescer = (*pathFilesystemQuiescer)(nil)

func (system platformSystem) podOverlayQuiescer() (filesystemQuiescer, error) {
	return system.volumeQuiescer(PodOverlayMountPath)
}

func (platformSystem) volumeQuiescer(path string) (filesystemQuiescer, error) {
	provided, err := guestconfig.HostProvided()
	if err != nil {
		return nil, err
	}
	if provided {
		return hostFrozenFilesystem{path: path}, nil
	}
	return &pathFilesystemQuiescer{path: path, separateFromRoot: true}, nil
}

type hostFrozenFilesystem struct {
	path string
}

func (filesystem hostFrozenFilesystem) Freeze() (returnErr error) {
	file, err := os.Open(filesystem.path)
	if err != nil {
		return fmt.Errorf("open filesystem %s: %w", filesystem.path, err)
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	if err := unix.Syncfs(int(file.Fd())); err != nil {
		return fmt.Errorf("write filesystem %s to the host: %w", filesystem.path, err)
	}
	return nil
}

func (hostFrozenFilesystem) Thaw() error {
	return nil
}

func (quiescer *pathFilesystemQuiescer) Freeze() error {
	if quiescer.file != nil {
		return nil
	}
	file, err := os.Open(quiescer.path)
	if err != nil {
		return fmt.Errorf("open filesystem %s: %w", quiescer.path, err)
	}
	if quiescer.separateFromRoot {
		if err := requireSeparateFilesystem(file); err != nil {
			return errors.Join(err, file.Close())
		}
	}
	if err := fsfreeze.Freeze(file); err != nil {
		return errors.Join(err, file.Close())
	}
	quiescer.file = file
	return nil
}

func (quiescer *pathFilesystemQuiescer) Thaw() error {
	if quiescer.file == nil {
		return nil
	}
	file := quiescer.file
	thawErr := fsfreeze.Thaw(file)
	if thawErr != nil && !errors.Is(thawErr, fsfreeze.ErrNotFrozen) {
		return thawErr
	}
	quiescer.file = nil
	if thawErr != nil {
		thawErr = fmt.Errorf("%w: %s: %w", errThawedElsewhere, quiescer.path, thawErr)
	}
	if err := file.Close(); err != nil {
		return errors.Join(thawErr, fmt.Errorf("close filesystem %s after thaw: %w", quiescer.path, err))
	}
	return thawErr
}

func requireSeparateFilesystem(file *os.File) error {
	var target, root unix.Stat_t
	if err := unix.Fstat(int(file.Fd()), &target); err != nil {
		return fmt.Errorf("stat filesystem %s: %w", file.Name(), err)
	}
	if err := unix.Stat(guestRootPath, &root); err != nil {
		return fmt.Errorf("stat guest root filesystem: %w", err)
	}
	if target.Dev == root.Dev {
		return fmt.Errorf("%s is not a separately mounted filesystem", file.Name())
	}
	return nil
}
