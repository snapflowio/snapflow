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

package vmm

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

const executablePermissionBits = 0o111

type HostAssets struct {
	CloudHypervisor        string
	CloudHypervisorVersion string
}

type Manager struct {
	assets HostAssets
}

func NewManager(assets HostAssets) (Manager, error) {
	normalized, err := assets.normalized()
	if err != nil {
		return Manager{}, err
	}
	return Manager{assets: normalized}, nil
}

func (manager Manager) Resolve(ctx context.Context) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	if err := verifyExecutable(manager.assets.CloudHypervisor); err != nil {
		return "", fmt.Errorf("cloud hypervisor executable: %w", err)
	}
	return manager.assets.CloudHypervisor, nil
}

func (manager Manager) Version() string {
	return manager.assets.CloudHypervisorVersion
}

func (assets HostAssets) normalized() (HostAssets, error) {
	path := filepath.Clean(strings.TrimSpace(assets.CloudHypervisor))
	if path == "." || !filepath.IsAbs(path) {
		return HostAssets{}, errors.New("cloud hypervisor path must be absolute")
	}
	version := strings.TrimSpace(assets.CloudHypervisorVersion)
	if version == "" {
		return HostAssets{}, errors.New("cloud hypervisor version is required")
	}
	return HostAssets{CloudHypervisor: path, CloudHypervisorVersion: version}, nil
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
