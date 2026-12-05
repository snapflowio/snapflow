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

package host

import (
	"errors"
	"fmt"
	"os"
	"strings"
)

const (
	TransparentHugePageDefragPath  = "/sys/kernel/mm/transparent_hugepage/defrag"
	TransparentHugePageDefragDefer = "defer"
	transparentHugePageDefragNever = "never"
	selectedModeOpen               = "["
	selectedModeClose              = "]"
)

func TransparentHugePageDefragMode() (string, error) {
	data, err := os.ReadFile(TransparentHugePageDefragPath)
	if err != nil {
		return "", fmt.Errorf("read the transparent huge page defrag mode: %w", err)
	}
	for _, field := range strings.Fields(string(data)) {
		if strings.HasPrefix(field, selectedModeOpen) && strings.HasSuffix(field, selectedModeClose) {
			return strings.TrimSuffix(strings.TrimPrefix(field, selectedModeOpen), selectedModeClose), nil
		}
	}
	return "", fmt.Errorf("no transparent huge page defrag mode is selected in %s", TransparentHugePageDefragPath)
}

func TransparentHugePageDefragCompatibility() error {
	mode, err := TransparentHugePageDefragMode()
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	switch mode {
	case TransparentHugePageDefragDefer, transparentHugePageDefragNever:
		return nil
	default:
		return fmt.Errorf(
			"transparent huge page defrag mode %q compacts memory synchronously when a guest faults a huge-page region; set %s to %q",
			mode, TransparentHugePageDefragPath, TransparentHugePageDefragDefer,
		)
	}
}
