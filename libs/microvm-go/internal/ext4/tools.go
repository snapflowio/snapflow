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

package ext4

import (
	"fmt"
	"os/exec"
	"strings"
	"syscall"
)

const mkfsBinary = "mkfs.ext4"

func MkfsPath() (string, error) {
	path, err := exec.LookPath(mkfsBinary)
	if err != nil {
		return "", fmt.Errorf("mkfs.ext4 was not found; install e2fsprogs to format overlay, config and data disks: %w", err)
	}
	return path, nil
}

func MkfsFailure(err error, output string) error {
	output = strings.TrimSpace(output)
	if strings.Contains(strings.ToLower(output), syscall.ENOSPC.Error()) {
		return fmt.Errorf("%w: %w: %s", err, syscall.ENOSPC, output)
	}
	return fmt.Errorf("%w: %s", err, output)
}
