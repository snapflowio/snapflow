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

package engine

import (
	"log/slog"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/runtime"
)

func leasedGPUs(paths datadir.Layout) ([]microvm.GPU, error) {
	journals, unreadable, err := runtime.ReadGPULeaseJournals(paths)
	if err != nil {
		return nil, err
	}
	for _, failure := range unreadable {
		slog.Warn("a GPU lease journal is unreadable; its GPU stays out of the inventory", "error", failure)
	}
	var leased []microvm.GPU
	for _, journal := range journals {
		for _, assignment := range journal.Assignments {
			leased = append(leased, microvm.GPU{PCIAddress: assignment.PCIAddress, Model: assignment.Model})
		}
	}
	return leased, nil
}
