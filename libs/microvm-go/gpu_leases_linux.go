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
	"log/slog"

	"github.com/snapflowio/microvm-go/host"
	"github.com/snapflowio/microvm-go/internal/datadir"
	microvmruntime "github.com/snapflowio/microvm-go/internal/runtime"
)

func leasedGPUs(paths datadir.Layout) ([]host.HostGPUDevice, error) {
	journals, unreadable, err := microvmruntime.ReadGPULeaseJournals(paths)
	if err != nil {
		return nil, err
	}
	for _, failure := range unreadable {
		slog.Warn("a GPU lease journal is unreadable; its GPU stays out of the inventory", "error", failure)
	}
	var leased []host.HostGPUDevice
	for _, journal := range journals {
		for _, assignment := range journal.Assignments {
			leased = append(leased, host.HostGPUDevice{PCIAddress: assignment.PCIAddress, Model: assignment.Model})
		}
	}
	return leased, nil
}
