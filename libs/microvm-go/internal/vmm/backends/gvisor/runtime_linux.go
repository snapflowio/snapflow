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

package gvisor

import (
	"context"
	"fmt"
	"os/exec"
	"strings"
	"time"
)

const (
	versionFlag    = "--version"
	versionPrefix  = "runsc version "
	versionTimeout = 10 * time.Second
)

func verifyRuntime(ctx context.Context, config Config) error {
	if err := requireDirectory(sidecars(config.Runtime)); err != nil {
		return fmt.Errorf("find the gVisor sidecars: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, versionTimeout)
	defer cancel()
	output, err := exec.CommandContext(ctx, config.Runtime, versionFlag).Output()
	if err != nil {
		return fmt.Errorf("read the version of %s: %w", config.Runtime, err)
	}
	for line := range strings.Lines(string(output)) {
		if version, found := strings.CutPrefix(strings.TrimSpace(line), versionPrefix); found {
			if version != config.Version {
				return fmt.Errorf("%s is %s, but %s is required", config.Runtime, version, config.Version)
			}
			return nil
		}
	}
	return fmt.Errorf("%s did not report its version", config.Runtime)
}
