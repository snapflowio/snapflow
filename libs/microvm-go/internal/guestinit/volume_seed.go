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
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/containerd/continuity/fs"
)

const (
	volumeModeReadWrite       = "rw"
	volumeModeReadOnly        = "ro"
	volumeLostAndFound        = "lost+found"
	volumeEmptinessBatchSize  = 8
	shadowedDirectoryPathForm = "/proc/self/fd/%d/."
)

type volumeSeed struct {
	directory *os.File
}

func openVolumeSeed(target, mode string) (*volumeSeed, error) {
	if mode == volumeModeReadOnly {
		return nil, nil
	}
	info, err := os.Lstat(target)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("inspect image directory %s: %w", target, err)
	}
	if !info.IsDir() {
		return nil, nil
	}
	directory, err := os.Open(target)
	if err != nil {
		return nil, fmt.Errorf("open image directory %s: %w", target, err)
	}
	return &volumeSeed{directory: directory}, nil
}

func (seed *volumeSeed) populate(target, volumePath string) error {
	if seed == nil {
		return nil
	}
	empty, err := volumeDirectoryEmpty(target)
	if err != nil || !empty {
		return err
	}
	source := fmt.Sprintf(shadowedDirectoryPathForm, seed.directory.Fd())
	if err := fs.CopyDir(target, source); err != nil {
		return fmt.Errorf("seed volume %s from the image directory: %w", volumePath, err)
	}
	Log("seeded empty volume %s from the image directory", volumePath)
	return nil
}

func (seed *volumeSeed) close() {
	if seed == nil {
		return
	}
	if err := seed.directory.Close(); err != nil {
		Log("close image directory handle: %v", err)
	}
}

func volumeDirectoryEmpty(path string) (empty bool, returnErr error) {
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
			if name != volumeLostAndFound {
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
