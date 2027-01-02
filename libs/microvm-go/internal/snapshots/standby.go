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

package snapshots

import (
	"fmt"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/jail/scopes"
)

const diskMargin = 256 << 20

func (m *Manager) PreflightDisk(metadata instancestore.Record) error {
	available, err := diskusage.Available(m.paths.InstanceDir(metadata.ID))
	if err != nil {
		return fmt.Errorf("measure free disk for the memory snapshot: %w", err)
	}
	required := uint64(metadata.MemoryQuota*units.GiB) + diskMargin
	if available >= required {
		return nil
	}
	return microvm.Errorf(
		microvm.CodeInsufficientSnapshotDisk,
		OperationStandby,
		"the memory snapshot needs %d bytes of free disk but %d are available",
		required,
		available,
	)
}

func CheckMemoryPolicy(metadata instancestore.Record) error {
	if !metadata.RequiresSecretEnv {
		return nil
	}
	return microvm.Errorf(
		microvm.CodeUnsupported,
		operationSnapshotMemory,
		"live memory snapshots are unavailable for instances with managed secrets; stop the instance before creating a snapshot",
	)
}

func LostSourceReason(oomWatch scopes.OOMWatch) string {
	killed, err := oomWatch.Fired()
	switch {
	case err != nil:
		return fmt.Sprintf("the VMM exited while writing the memory snapshot (OOM status unavailable: %v)", err)
	case killed:
		return "the memory cgroup OOM killer ended the VMM while it wrote the memory snapshot"
	default:
		return "the VMM exited while writing the memory snapshot"
	}
}
