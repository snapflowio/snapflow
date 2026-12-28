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

package instances

import (
	"context"
	"fmt"
	"sort"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (m *Manager) List(ctx context.Context) ([]microvm.Observation, error) {
	listing, err := instancestore.List(m.paths)
	if err != nil {
		return nil, fmt.Errorf("list instances: %w", err)
	}
	for instanceID, readErr := range listing.Unreadable {
		m.logger.WarnContext(ctx, "instance list omits quarantined instance", "instance_id", instanceID, "error", readErr)
	}
	metadata := listing.Instances
	sort.Slice(metadata, func(left, right int) bool {
		return metadata[left].ID < metadata[right].ID
	})
	observations := make([]microvm.Observation, 0, len(metadata))
	for index := range metadata {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		observations = append(observations, m.observeIdle(ctx, metadata[index]))
	}
	return observations, nil
}

func (m *Manager) Observe(ctx context.Context, instanceID string) (microvm.Observation, error) {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return microvm.Observation{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return microvm.Observation{}, err
	}
	return m.observeLocked(ctx, metadata), nil
}

func (m *Manager) observeIdle(ctx context.Context, metadata instancestore.Record) microvm.Observation {
	if m.settled(metadata) {
		return m.observeSettled(ctx, metadata)
	}
	guard, acquired, err := m.lifecycle.TryLock(metadata.ID)
	if err != nil {
		m.logger.WarnContext(ctx, "runtime inspection degraded to durable metadata", "instance_id", metadata.ID, "error", err)
	}
	if !acquired {
		return observation(metadata, infoFromRecord(metadata), false)
	}
	defer guard.Release()
	return m.observeLocked(ctx, metadata)
}

func (m *Manager) settled(metadata instancestore.Record) bool {
	switch metadata.State {
	case "":
		return false
	case microvm.StateStarted:
		process, err := vmm.ReadPID(m.paths.InstancePID(metadata.ID))
		return err == nil && process.PID == metadata.PID
	case microvm.StatePaused:
		return !metadata.SnapshotIdentityQuiesced
	default:
		return true
	}
}

func (m *Manager) observeSettled(ctx context.Context, metadata instancestore.Record) microvm.Observation {
	info, err := m.recordInfo(ctx, metadata, metadata.State)
	if err != nil {
		m.logger.WarnContext(ctx, "runtime inspection degraded to durable metadata", "instance_id", metadata.ID, "error", err)
		return observation(metadata, infoFromRecord(metadata), false)
	}
	return observation(metadata, info, true)
}

func (m *Manager) observeLocked(ctx context.Context, metadata instancestore.Record) microvm.Observation {
	info, err := m.infoLocked(ctx, metadata.ID)
	if err != nil {
		m.logger.WarnContext(ctx, "runtime inspection degraded to durable metadata", "instance_id", metadata.ID, "error", err)
		return observation(metadata, infoFromRecord(metadata), false)
	}
	return observation(metadata, info, true)
}

func observation(metadata instancestore.Record, info microvm.Info, complete bool) microvm.Observation {
	return microvm.Observation{
		ID:                  metadata.ID,
		Identity:            metadata.Identity,
		GenerationID:        metadata.GenerationID,
		Images:              metadata.ImageReferences(),
		Info:                info,
		ControlPlaneManaged: controlPlaneManaged(metadata),
		BuildTenant:         metadata.BuildTenant,
		InspectionComplete:  complete,
	}
}

func controlPlaneManaged(metadata instancestore.Record) bool {
	return !metadata.TemplateSeed && !vmKind(metadata).Internal()
}

func infoFromRecord(metadata instancestore.Record) microvm.Info {
	return microvm.Info{
		State:           metadata.State,
		CPUVCPUs:        metadata.CPUQuota,
		CPUShare:        metadata.RawRequest.CPUShare,
		MemoryGiB:       metadata.MemoryQuota,
		StorageGiB:      metadata.StorageQuota,
		RestartPolicy:   metadata.RestartPolicy,
		RestartStatus:   metadata.RestartStatus,
		Termination:     metadata.Termination,
		WorkloadReadyAt: metadata.WorkloadReadyAt,
		Containers:      containerStatuses(metadata),
	}
}
