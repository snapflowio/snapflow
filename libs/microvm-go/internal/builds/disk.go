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

	"github.com/snapflowio/microvm-go/internal/admission"
)

func (m *Manager) reserveDisk(ctx context.Context, id string) error {
	m.diskMu.Lock()
	defer m.diskMu.Unlock()
	if m.diskHolds[id] == 0 {
		headroom, err := m.config.VMs.DiskHeadroom(id)
		if err != nil {
			return err
		}
		m.config.ReclaimDisk(ctx, headroom)
		if err := m.config.Admission.Admit(buildDiskAllocationPrefix+id, admission.Resources{DiskGiB: headroom}); err != nil {
			return admission.Annotate("reserve build disk", err)
		}
	}
	m.diskHolds[id]++
	return nil
}

func (m *Manager) releaseDisk(id string) {
	m.diskMu.Lock()
	defer m.diskMu.Unlock()
	m.diskHolds[id]--
	if m.diskHolds[id] > 0 {
		return
	}
	delete(m.diskHolds, id)
	m.config.Admission.Remove(buildDiskAllocationPrefix + id)
	m.config.Admission.RequestSample()
}
