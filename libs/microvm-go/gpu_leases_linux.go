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

package microvm

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go/devices"
	"github.com/snapflowio/microvm-go/host"
	"github.com/snapflowio/microvm-go/layout"
)

func leasedGPUs(paths layout.Paths) ([]host.HostGPUDevice, error) {
	directory := paths.SystemGPULeasesDir()
	entries, err := os.ReadDir(directory)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("list GPU lease journals: %w", err)
	}
	extension := filepath.Ext(paths.SystemGPULease(""))
	var leased []host.HostGPUDevice
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != extension {
			continue
		}
		path := filepath.Join(directory, entry.Name())
		data, err := os.ReadFile(path)
		if err != nil {
			return nil, fmt.Errorf("read GPU lease journal %s: %w", path, err)
		}
		var journal struct {
			Assignments []devices.GPUDevice `json:"assignments"`
		}
		if err := json.Unmarshal(data, &journal); err != nil {
			slog.Warn("a GPU lease journal is unreadable; its GPU stays out of the inventory", "path", path, "error", err)
			continue
		}
		for _, assignment := range journal.Assignments {
			leased = append(leased, host.HostGPUDevice{PCIAddress: assignment.PCIAddress, Model: assignment.Model})
		}
	}
	return leased, nil
}
