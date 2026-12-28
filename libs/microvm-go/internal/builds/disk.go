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

package builds

import (
	"context"
	"sync"

	"github.com/snapflowio/microvm-go/internal/admission"
)

type diskHold struct {
	mu       sync.Mutex
	users    int
	admitted bool
}

func (m *Manager) reserveDisk(ctx context.Context, id string) error {
	hold := m.joinDiskHold(id)
	hold.mu.Lock()
	defer hold.mu.Unlock()
	if hold.admitted {
		return nil
	}
	if err := m.admitDisk(ctx, id); err != nil {
		m.leaveDiskHold(id, hold)
		return err
	}
	hold.admitted = true
	return nil
}

func (m *Manager) admitDisk(ctx context.Context, id string) error {
	headroom, err := m.config.VMs.DiskHeadroom(id)
	if err != nil {
		return err
	}
	m.config.ReclaimDisk(ctx, headroom)
	if err := m.config.Admission.Admit(ctx, buildDiskAllocationPrefix+id, admission.Resources{DiskGiB: headroom}); err != nil {
		return admission.Annotate("reserve build disk", err)
	}
	return nil
}

func (m *Manager) releaseDisk(id string) {
	m.diskMu.Lock()
	hold := m.diskHolds[id]
	m.diskMu.Unlock()
	hold.mu.Lock()
	defer hold.mu.Unlock()
	m.leaveDiskHold(id, hold)
}

func (m *Manager) joinDiskHold(id string) *diskHold {
	m.diskMu.Lock()
	defer m.diskMu.Unlock()
	hold, exists := m.diskHolds[id]
	if !exists {
		hold = &diskHold{}
		m.diskHolds[id] = hold
	}
	hold.users++
	return hold
}

func (m *Manager) leaveDiskHold(id string, hold *diskHold) {
	m.diskMu.Lock()
	defer m.diskMu.Unlock()
	hold.users--
	if hold.users > 0 {
		return
	}
	delete(m.diskHolds, id)
	if hold.admitted {
		m.config.Admission.Remove(buildDiskAllocationPrefix + id)
		m.config.Admission.RequestSample()
	}
}
