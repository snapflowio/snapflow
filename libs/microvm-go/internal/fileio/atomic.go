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

package fileio

import (
	"crypto/rand"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

const (
	temporaryPattern    = ".snapflow-atomic-*"
	temporaryLinkPrefix = ".snapflow-link-"
)

func WriteAtomic(path string, data []byte, mode os.FileMode) (returnErr error) {
	directory := filepath.Dir(path)
	if err := os.MkdirAll(directory, SharedDirectory); err != nil {
		return fmt.Errorf("create destination directory: %w", err)
	}
	temporary, err := os.CreateTemp(directory, temporaryPattern)
	if err != nil {
		return fmt.Errorf("create temporary file: %w", err)
	}
	temporaryPath := temporary.Name()
	temporaryOpen := true
	installed := false
	defer func() {
		if temporaryOpen {
			returnErr = errors.Join(returnErr, Close(temporary, "temporary atomic file"))
		}
		if !installed {
			returnErr = errors.Join(returnErr, Remove(temporaryPath, "temporary atomic file"))
		}
	}()
	if _, err := temporary.Write(data); err != nil {
		return fmt.Errorf("write temporary file: %w", err)
	}
	if err := temporary.Chmod(mode); err != nil {
		return fmt.Errorf("set temporary file permissions: %w", err)
	}
	if err := temporary.Sync(); err != nil {
		return fmt.Errorf("sync temporary file: %w", err)
	}
	temporaryOpen = false
	if err := temporary.Close(); err != nil {
		return fmt.Errorf("close temporary file: %w", err)
	}
	if err := os.Rename(temporaryPath, path); err != nil {
		return fmt.Errorf("replace destination file: %w", err)
	}
	installed = true
	return nil
}

func ReplaceSymlink(target, link string) error {
	if current, err := os.Readlink(link); err == nil && current == target {
		return nil
	}
	temporary := filepath.Join(filepath.Dir(link), temporaryLinkPrefix+rand.Text())
	if err := os.Symlink(target, temporary); err != nil {
		return fmt.Errorf("create temporary symlink: %w", err)
	}
	if err := os.Rename(temporary, link); err != nil {
		return errors.Join(fmt.Errorf("replace symlink %s: %w", link, err), Remove(temporary, "temporary symlink"))
	}
	return nil
}

func SyncPaths(paths ...string) error {
	groups, err := groupByFilesystem(paths)
	if err != nil {
		return err
	}
	var syncErrors []error
	for _, group := range groups {
		if len(group) == 1 {
			syncErrors = append(syncErrors, syncPath(group[0]), syncPath(filepath.Dir(group[0])))
			continue
		}
		syncErrors = append(syncErrors, syncFilesystem(filepath.Dir(group[0])))
	}
	return errors.Join(syncErrors...)
}

func SyncParent(path string) error {
	return syncPath(filepath.Dir(path))
}

func SyncTree(root string) error {
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() || entry.Type().IsRegular() {
			return syncPath(path)
		}
		return nil
	})
	if err != nil {
		return err
	}
	return syncPath(filepath.Dir(root))
}

func syncPath(path string) (returnErr error) {
	handle, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open %s for sync: %w", path, err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, Close(handle, path))
	}()
	if err := handle.Sync(); err != nil {
		return fmt.Errorf("sync %s: %w", path, err)
	}
	return nil
}
