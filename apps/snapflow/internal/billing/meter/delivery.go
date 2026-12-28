// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package meter

import (
	"cmp"
	"context"
	"errors"
	"maps"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"golang.org/x/sync/errgroup"
)

const (
	maximumReadingAge       = 15 * time.Minute
	listPlacementsOperation = "list usage placements"
	submitReceiptOperation  = "submit usage receipt"
)

type placementKey struct {
	workloadID string
	generation uint32
}

func (reporter *Reporter) deliverPending(ctx context.Context, placements []apiclient.MachineReportablePlacement) bool {
	readings, quarantined, err := reporter.store.LoadUsageReadings(ctx)
	if err != nil {
		if ctx.Err() == nil {
			reporter.log.ErrorContext(ctx, "Failed to load pending usage readings", "error", err)
		}
		return false
	}
	state.LogDeadLetters(ctx, reporter.log, quarantined)
	reporter.pruneClosed(placements)
	reportable := reportablePlacements(placements)
	groups := groupByPlacement(readings)
	var group errgroup.Group
	group.SetLimit(sampleParallelism)
	for key, readings := range groups {
		if ctx.Err() != nil {
			break
		}
		placement, found := reportable[key]
		group.Go(func() error {
			return reporter.deliverPlacement(ctx, placement, found, readings)
		})
	}
	return group.Wait() == nil && ctx.Err() == nil
}

func (reporter *Reporter) deliverPlacement(
	ctx context.Context,
	placement apiclient.MachineReportablePlacement,
	reportable bool,
	readings []state.UsageReading,
) error {
	heads := make(usageHeads, len(placement.UsageHeads))
	for _, head := range placement.UsageHeads {
		heads[head.GenerationId] = head.PayloadDigest
	}
	for _, reading := range readings {
		if !reporter.deliver(ctx, placement, reportable, heads, reading) {
			return errReadingUndelivered
		}
	}
	return nil
}

func (reporter *Reporter) pruneClosed(placements []apiclient.MachineReportablePlacement) {
	reporter.mu.Lock()
	defer reporter.mu.Unlock()
	maps.DeleteFunc(reporter.closed, func(closed uuid.UUID, _ struct{}) bool {
		return !slices.ContainsFunc(placements, func(placement apiclient.MachineReportablePlacement) bool {
			return placement.PlacementId == closed
		})
	})
}

func (reporter *Reporter) close(placement apiclient.MachineReportablePlacement, reading state.UsageReading) {
	if placement.ReleasedAt == nil || reading.Sample.SampledAt.Before(*placement.ReleasedAt) {
		return
	}
	reporter.mu.Lock()
	defer reporter.mu.Unlock()
	reporter.closed[placement.PlacementId] = struct{}{}
}

func (reporter *Reporter) isClosed(placement apiclient.MachineReportablePlacement) bool {
	reporter.mu.Lock()
	defer reporter.mu.Unlock()
	_, closed := reporter.closed[placement.PlacementId]
	return closed
}

func reportablePlacements(placements []apiclient.MachineReportablePlacement) map[placementKey]apiclient.MachineReportablePlacement {
	reportable := make(map[placementKey]apiclient.MachineReportablePlacement, len(placements))
	for _, placement := range placements {
		if generation, err := assignmentGeneration(placement.AssignmentGeneration); err == nil {
			reportable[placementKey{workloadID: placement.WorkloadId.String(), generation: generation}] = placement
		}
	}
	return reportable
}

func groupByPlacement(readings []state.UsageReading) map[placementKey][]state.UsageReading {
	firstSaved := make(map[string]int64)
	groups := make(map[placementKey][]state.UsageReading)
	for _, reading := range readings {
		if first, seen := firstSaved[reading.Sample.GenerationID]; !seen || reading.ID < first {
			firstSaved[reading.Sample.GenerationID] = reading.ID
		}
		key := placementKey{workloadID: reading.WorkloadID, generation: reading.AssignmentGeneration}
		groups[key] = append(groups[key], reading)
	}
	for _, group := range groups {
		slices.SortFunc(group, func(left, right state.UsageReading) int {
			return cmp.Or(
				cmp.Compare(firstSaved[left.Sample.GenerationID], firstSaved[right.Sample.GenerationID]),
				cmp.Compare(left.Sample.Sequence, right.Sample.Sequence),
				cmp.Compare(left.ID, right.ID),
			)
		})
	}
	return groups
}

func (reporter *Reporter) deliver(
	ctx context.Context,
	placement apiclient.MachineReportablePlacement,
	reportable bool,
	heads usageHeads,
	reading state.UsageReading,
) (settled bool) {
	if !reportable {
		if time.Since(reading.Sample.SampledAt) <= maximumReadingAge {
			return false
		}
		reporter.log.WarnContext(ctx, "Dropping a usage reading whose placement is no longer reportable",
			"workload_id", reading.WorkloadID, "assignment_generation", reading.AssignmentGeneration)
		return reporter.forget(ctx, reading)
	}
	if reporter.isClosed(placement) {
		return reporter.forget(ctx, reading)
	}
	err := reporter.submit(ctx, placement, heads, reading)
	if err == nil {
		reporter.close(placement, reading)
		return reporter.forget(ctx, reading)
	}
	if !errors.Is(err, ErrUnreportableReading) && !control.IsRefusal(err) {
		if ctx.Err() == nil {
			reporter.log.WarnContext(ctx, "Usage reading delivery failed; it will be resent",
				"workload_id", reading.WorkloadID, "placement_id", placement.PlacementId, "error", err)
		}
		return false
	}
	reporter.log.WarnContext(ctx, "Control plane refused a usage reading; dropping it",
		"workload_id", reading.WorkloadID, "placement_id", placement.PlacementId, "error", err)
	return reporter.forget(ctx, reading)
}

func (reporter *Reporter) submit(
	ctx context.Context,
	placement apiclient.MachineReportablePlacement,
	heads usageHeads,
	reading state.UsageReading,
) error {
	receipt, err := signReceipt(reporter.identity, placement, reading.Sample, heads)
	if err != nil {
		return err
	}
	payloadDigest, err := submitReceipt(ctx, reporter.client, *receipt)
	if err != nil {
		return err
	}
	heads[receipt.GenerationId] = payloadDigest
	return nil
}

func (reporter *Reporter) forget(ctx context.Context, reading state.UsageReading) bool {
	if err := reporter.store.DeleteUsageReading(ctx, reading.ID); err != nil {
		reporter.log.ErrorContext(ctx, "Failed to forget a settled usage reading", "workload_id", reading.WorkloadID, "error", err)
		return false
	}
	return true
}
