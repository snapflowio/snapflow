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
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type preparation struct {
	generation   uint32
	generationID string
	sequence     uint64
	resources    apiclient.SandboxResources
}

func (reporter *Reporter) Prepare(
	ctx context.Context,
	assignment sandboxruntime.Assignment,
	resources apiclient.SandboxResources,
) func() {
	generation, err := assignmentGeneration(assignment.Generation)
	if err != nil {
		reporter.log.WarnContext(ctx, "Skipped the preparation meter of an invalid assignment", "sandbox_id", assignment.SandboxID, "error", err)
		return func() {}
	}
	prepared := &preparation{generation: generation, generationID: uuid.NewString(), resources: resources}
	reporter.mu.Lock()
	reporter.preparations[assignment.SandboxID] = prepared
	reporter.mu.Unlock()
	reporter.readPreparation(ctx, assignment.SandboxID, generation)
	reporter.signal()
	return func() {
		reporter.readPreparation(context.WithoutCancel(ctx), assignment.SandboxID, generation)
		reporter.mu.Lock()
		if reporter.preparations[assignment.SandboxID] == prepared {
			delete(reporter.preparations, assignment.SandboxID)
		}
		reporter.mu.Unlock()
		reporter.signal()
	}
}

func (reporter *Reporter) readPreparation(ctx context.Context, sandboxID string, generation uint32) {
	sample, preparing := reporter.preparationSample(sandboxID, generation)
	if !preparing {
		return
	}
	if err := reporter.save(ctx, sandboxID, generation, false, sample); err != nil && ctx.Err() == nil {
		reporter.log.WarnContext(ctx, "Failed to take a preparation usage reading", "sandbox_id", sandboxID, "error", err)
	}
}

func (reporter *Reporter) preparationSample(sandboxID string, generation uint32) (microvm.UsageSample, bool) {
	reporter.mu.Lock()
	defer reporter.mu.Unlock()
	prepared := reporter.preparations[sandboxID]
	if prepared == nil || prepared.generation != generation {
		return microvm.UsageSample{}, false
	}
	prepared.sequence++
	resources := prepared.resources
	return microvm.UsageSample{
		Sequence:             prepared.sequence,
		SampledAt:            time.Now().UTC(),
		GenerationID:         prepared.generationID,
		AssignmentGeneration: int(generation),
		State:                string(microvm.StatePullingImage),
		CPUVCPUs:             int64(resources.CpuQuota),
		MemoryGiB:            int64(resources.MemoryQuota),
		StorageGiB:           int64(resources.StorageQuota),
		GPUCount:             int64(resources.GpuQuota),
	}, true
}
