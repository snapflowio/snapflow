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

package trustedpath

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"syscall"
)

const (
	rootUserID              = 0
	rootGroupID             = 0
	foreignWritePermissions = 0o022
	foreignPermissions      = 0o077
)

func Create(path string, mode os.FileMode) error {
	return os.MkdirAll(path, mode)
}

func Own(path string) error {
	return os.Chown(path, rootUserID, rootGroupID)
}

func Verify(path string, info fs.FileInfo) error {
	if err := VerifyOwner(path, info); err != nil {
		return err
	}
	if info.Mode().Perm()&foreignWritePermissions != 0 {
		return fmt.Errorf("trusted path %q must not be group- or other-writable", path)
	}
	return nil
}

func VerifyOwner(path string, info fs.FileInfo) error {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return fmt.Errorf("inspect trusted ownership for %q", path)
	}
	if stat.Uid != rootUserID {
		return fmt.Errorf("trusted path %q must be owned by root", path)
	}
	return nil
}

func Private(_ string, info fs.FileInfo) (bool, error) {
	return info.Mode().Perm()&foreignPermissions == 0, nil
}

func VerifyAncestors(path string) error {
	for candidate := filepath.Clean(path); ; candidate = filepath.Dir(candidate) {
		info, err := os.Lstat(candidate)
		if err != nil {
			return fmt.Errorf("inspect trusted path %q: %w", candidate, err)
		}
		if !info.IsDir() {
			return fmt.Errorf("trusted path %q is not a directory", candidate)
		}
		if err := Verify(candidate, info); err != nil {
			return err
		}
		if filepath.Dir(candidate) == candidate {
			return nil
		}
	}
}
