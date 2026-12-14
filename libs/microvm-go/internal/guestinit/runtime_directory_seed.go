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
	"os"
	"path/filepath"

	"github.com/containerd/continuity/fs"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

func seedRuntimeDirectory(imageDirectory, liveDirectory string) error {
	entries, err := os.ReadDir(imageDirectory)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read image directory %s: %w", imageDirectory, err)
	}
	for _, entry := range entries {
		source := filepath.Join(imageDirectory, entry.Name())
		target := filepath.Join(liveDirectory, entry.Name())
		if _, err := os.Lstat(target); err == nil {
			continue
		} else if !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("inspect %s: %w", target, err)
		}
		if err := seedRuntimeEntry(entry, source, target); err != nil {
			return err
		}
	}
	return nil
}

func seedRuntimeEntry(entry os.DirEntry, source, target string) error {
	switch {
	case entry.IsDir():
		if err := os.Mkdir(target, fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", target, err)
		}
		if err := fs.CopyDir(target, source); err != nil {
			return fmt.Errorf("copy image directory %s: %w", source, err)
		}
	case entry.Type()&os.ModeSymlink != 0:
		link, err := os.Readlink(source)
		if err != nil {
			return fmt.Errorf("read image link %s: %w", source, err)
		}
		if err := os.Symlink(link, target); err != nil {
			return fmt.Errorf("create link %s: %w", target, err)
		}
	default:
		if err := fs.CopyFile(target, source); err != nil {
			return fmt.Errorf("copy image file %s: %w", source, err)
		}
	}
	return nil
}
