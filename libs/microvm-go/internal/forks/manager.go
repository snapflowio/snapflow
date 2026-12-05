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

package forks

import (
	"context"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const Operation = "fork"

type Config struct {
	Paths          datadir.Layout
	Launcher       *vm.Launcher
	Admission      *admission.Controller
	Snapshots      *snapshots.Manager
	ReclaimDisk    admission.ReclaimFunc
	CloneAvailable bool
}

type Options struct {
	ShareSnapshotMemory bool
	AvailableCapacity   bool
}

type Manager struct {
	config Config
}

func NewManager(config Config) *Manager {
	return &Manager{config: config}
}

func (m *Manager) Reserve(
	ctx context.Context,
	source admission.Instance,
	request microvm.ForkRequest,
	options Options,
) (*admission.Reservation, error) {
	if err := m.config.Admission.ValidateShape(source.Active()); err != nil {
		return nil, err
	}
	forkReservation := source.Stored()
	if !options.ShareSnapshotMemory {
		forkReservation.DiskGiB += request.SnapshotDiskGiB
	}
	if options.AvailableCapacity {
		return m.config.Admission.ReserveAvailable(ctx, request.ID, forkReservation)
	}
	if !options.ShareSnapshotMemory {
		m.config.ReclaimDisk(ctx, forkReservation.DiskGiB)
	}
	return m.config.Admission.Reserve(ctx, request.ID, forkReservation)
}
