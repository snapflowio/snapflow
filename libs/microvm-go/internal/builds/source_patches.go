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

package builds

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"slices"
	"strings"
	"syscall"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	gitDirectory = ".git"

	patchesNotice = "[snapflow] applying patches: %d\n"
	patchNotice   = "[snapflow] %s\n"

	patchUpdated       = "updated %s"
	patchCreated       = "created %s"
	patchDeleted       = "deleted %s"
	patchUpdateMissing = "warning: the source has no file %s to update, so the patch created it"
	patchDeleteMissing = "warning: the source has no file %s to delete"
)

func (run buildRun) applyPatches() error {
	patches := run.job.request.Patches
	if len(patches) == 0 {
		return nil
	}
	if _, err := fmt.Fprintf(run.log, patchesNotice, len(patches)); err != nil {
		return fmt.Errorf("write the patches to the build log: %w", err)
	}
	for _, patch := range patches {
		outcome, err := run.tree().patch(patch)
		if err != nil {
			return err
		}
		if _, err := fmt.Fprintf(run.log, patchNotice, fmt.Sprintf(outcome, patch.Path)); err != nil {
			return fmt.Errorf("write the patch of %s to the build log: %w", patch.Path, err)
		}
	}
	return nil
}

func (tree sourceTree) patch(patch microvm.BuildPatch) (string, error) {
	if !patchablePath(patch.Path) {
		return "", invalidContextf("the patch path %q must name a file inside the source", patch.Path)
	}
	var outcome string
	err := tree.within(func(root *os.Root) (err error) {
		outcome, err = patchFile(root, patch)
		if leavesRoot(err) {
			return invalidContextf("the patch for %s leaves the source directory through a symbolic link", patch.Path)
		}
		if err != nil && !errors.Is(err, microvm.ErrInvalidBuildContext) {
			return fmt.Errorf("apply the patch for %s: %w", patch.Path, err)
		}
		return err
	})
	return outcome, err
}

func patchablePath(name string) bool {
	return fs.ValidPath(name) && name != archiveRootEntry && !slices.ContainsFunc(strings.Split(name, "/"), func(component string) bool {
		return strings.EqualFold(component, gitDirectory)
	})
}

func leavesRoot(err error) bool {
	var pathErr *fs.PathError
	var errno syscall.Errno
	return errors.As(err, &pathErr) && !errors.As(pathErr.Err, &errno)
}

func patchFile(root *os.Root, patch microvm.BuildPatch) (string, error) {
	info, err := root.Lstat(patch.Path)
	if patch.Type == microvm.BuildPatchDelete {
		return deletePatched(root, patch.Path, info, err)
	}
	mode, outcome := fs.FileMode(fileio.SharedFile), patchCreated
	switch {
	case err == nil && info.IsDir():
		return "", patchedDirectory(patch.Path)
	case err == nil:
		outcome = patchUpdated
		if info.Mode().IsRegular() {
			mode = info.Mode().Perm()
		}
	case !errors.Is(err, fs.ErrNotExist):
		return "", err
	case patch.Type == microvm.BuildPatchUpdate:
		outcome = patchUpdateMissing
	}
	return outcome, replaceEntry(root, patch.Path, patch.Content, mode)
}

func patchedDirectory(name string) error {
	return invalidContextf("the patch for %s names a directory of the source, not a file", name)
}

func deletePatched(root *os.Root, name string, info fs.FileInfo, err error) (string, error) {
	switch {
	case errors.Is(err, fs.ErrNotExist), errors.Is(err, syscall.ENOTDIR):
		return patchDeleteMissing, nil
	case err != nil:
		return "", err
	case info.IsDir():
		return "", patchedDirectory(name)
	default:
		return patchDeleted, root.Remove(name)
	}
}
