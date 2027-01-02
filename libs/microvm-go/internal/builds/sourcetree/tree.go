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

package sourcetree

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

type Tree struct {
	Root string
}

func (tree Tree) Relative(name string) (string, error) {
	return safeArchivePath(strings.TrimPrefix(path.Clean("/"+strings.TrimSpace(name)), "/"))
}

func (tree Tree) within(work func(*os.Root) error) (returnErr error) {
	root, err := os.OpenRoot(tree.Root)
	if err != nil {
		return fmt.Errorf("open build context root: %w", err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("close build context root: %w", closeErr))
		}
	}()
	return contextEntryError(work(root))
}

func (tree Tree) Directory(name string) (string, error) {
	err := tree.within(func(root *os.Root) error {
		info, err := root.Stat(name)
		if errors.Is(err, fs.ErrNotExist) || (err == nil && !info.IsDir()) {
			return InvalidContextf("the source has no directory %q", name)
		}
		return err
	})
	if err != nil {
		return "", err
	}
	resolved, err := filepath.EvalSymlinks(filepath.Join(tree.Root, filepath.FromSlash(name)))
	if err != nil {
		return "", fmt.Errorf("resolve the build directory: %w", err)
	}
	return resolved, nil
}

func (tree Tree) RequireFile(name string) error {
	return tree.within(func(root *os.Root) error {
		info, err := root.Stat(name)
		if errors.Is(err, fs.ErrNotExist) || (err == nil && !info.Mode().IsRegular()) {
			return InvalidContextf("the source has no file %q", name)
		}
		return err
	})
}

func (tree Tree) ReplaceFile(name, content string) error {
	return tree.within(func(root *os.Root) error {
		return replaceEntry(root, name, content, fileio.SharedFile)
	})
}

func replaceEntry(root *os.Root, name, content string, mode fs.FileMode) error {
	if parent := path.Dir(name); parent != ArchiveRootEntry {
		if err := makeSharedDirectories(root, parent); err != nil {
			return fmt.Errorf("create the directory of %s: %w", name, err)
		}
	}
	if err := root.Remove(name); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("replace %s in the build context: %w", name, err)
	}
	if err := root.WriteFile(name, []byte(content), mode); err != nil {
		return fmt.Errorf("write %s to the build context: %w", name, err)
	}
	if err := root.Chmod(name, mode); err != nil {
		return fmt.Errorf("set the permissions of %s in the build context: %w", name, err)
	}
	return nil
}
