// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package meter

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type occupancy struct {
	state        microvm.State
	runningSince time.Time
	generation   uint32
	generationID string
	sequence     uint64
	resources    apiclient.WorkloadResources
}

func (reporter *Reporter) Prepare(
	ctx context.Context,
	assignment vmruntime.Assignment,
	resources apiclient.WorkloadResources,
) func() {
	return reporter.occupy(ctx, assignment, &occupancy{state: microvm.StatePullingImage, resources: resources})
}

func (reporter *Reporter) Build(
	ctx context.Context,
	assignment vmruntime.Assignment,
	resources apiclient.WorkloadResources,
) func() {
	return reporter.occupy(ctx, assignment, &occupancy{
		state: microvm.StateStarted, runningSince: time.Now(), resources: resources,
	})
}

func (reporter *Reporter) occupy(ctx context.Context, assignment vmruntime.Assignment, occupied *occupancy) func() {
	generation, err := assignmentGeneration(assignment.Generation)
	if err != nil {
		reporter.log.WarnContext(ctx, "Skipped the usage meter of an invalid assignment", "workload_id", assignment.WorkloadID, "error", err)
		return func() {}
	}
	occupied.generation, occupied.generationID = generation, uuid.NewString()
	reporter.mu.Lock()
	reporter.occupancies[assignment.WorkloadID] = occupied
	reporter.mu.Unlock()
	reporter.readOccupancy(ctx, assignment.WorkloadID, generation)
	reporter.signal()
	return func() {
		reporter.readOccupancy(context.WithoutCancel(ctx), assignment.WorkloadID, generation)
		reporter.mu.Lock()
		if reporter.occupancies[assignment.WorkloadID] == occupied {
			delete(reporter.occupancies, assignment.WorkloadID)
		}
		reporter.mu.Unlock()
		reporter.signal()
	}
}

func (reporter *Reporter) readOccupancy(ctx context.Context, workloadID string, generation uint32) {
	sample, occupied := reporter.occupancySample(workloadID, generation)
	if !occupied {
		return
	}
	reading := state.UsageReading{WorkloadID: workloadID, AssignmentGeneration: generation, Occupancy: true, Sample: sample}
	if err := reporter.save(ctx, reading); err != nil && ctx.Err() == nil {
		reporter.log.WarnContext(ctx, "Failed to take a usage reading of occupied capacity", "workload_id", workloadID, "error", err)
	}
}

func (reporter *Reporter) occupancySample(workloadID string, generation uint32) (microvm.UsageSample, bool) {
	reporter.mu.Lock()
	defer reporter.mu.Unlock()
	occupied := reporter.occupancies[workloadID]
	if occupied == nil || occupied.generation != generation {
		return microvm.UsageSample{}, false
	}
	occupied.sequence++
	resources := occupied.resources
	sample := microvm.UsageSample{
		Sequence:             occupied.sequence,
		SampledAt:            time.Now().UTC(),
		GenerationID:         occupied.generationID,
		AssignmentGeneration: int(generation),
		State:                string(occupied.state),
		CPUVCPUs:             int64(resources.CpuQuota),
		MemoryGiB:            int64(resources.MemoryQuota),
		StorageGiB:           int64(resources.StorageQuota),
		GPUCount:             int64(resources.GpuQuota),
	}
	if !occupied.runningSince.IsZero() {
		sample.RunningMillis = uint64(time.Since(occupied.runningSince).Milliseconds())
	}
	return sample, true
}
