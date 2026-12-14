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

package cloudhypervisor

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const executablePermissionBits = 0o111

type BinaryInfo struct {
	Path    string
	Version string
}

func (info BinaryInfo) Normalized() (BinaryInfo, error) {
	path := filepath.Clean(strings.TrimSpace(info.Path))
	if path == "." || !filepath.IsAbs(path) {
		return BinaryInfo{}, errors.New("cloud hypervisor path must be absolute")
	}
	version := strings.TrimSpace(info.Version)
	if version == "" {
		return BinaryInfo{}, errors.New("cloud hypervisor version is required")
	}
	return BinaryInfo{Path: path, Version: version}, nil
}

func VerifyBinary(ctx context.Context, info BinaryInfo) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := verifyExecutable(info.Path); err != nil {
		return fmt.Errorf("cloud hypervisor executable: %w", err)
	}
	return nil
}

func verifyExecutable(path string) error {
	info, err := os.Lstat(path)
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return errors.New("path is not a regular file")
	}
	if info.Mode().Perm()&executablePermissionBits == 0 {
		return errors.New("path is not executable")
	}
	return nil
}
