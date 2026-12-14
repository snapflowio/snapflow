// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package meter

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
	"golang.org/x/sync/errgroup"
)

const (
	reportInterval    = 30 * time.Second
	sampleParallelism = 8
	componentName     = "usage_reporter"
)

type UsageSampler interface {
	UsageSample(context.Context, string) (microvm.UsageSample, error)
}

type Reporter struct {
	log          *slog.Logger
	runtime      UsageSampler
	identity     *state.Identity
	client       *control.Client
	store        ReadingStore
	pending      chan struct{}
	mu           sync.Mutex
	queued       map[string]uint32
	preparations map[string]*preparation
}

func New(
	client *control.Client,
	runtime UsageSampler,
	identity *state.Identity,
	store ReadingStore,
) (*Reporter, error) {
	if err := identity.Validate(); err != nil {
		return nil, fmt.Errorf("validate usage signing identity: %w", err)
	}
	return &Reporter{
		log:          slog.Default().With(slog.String("component", componentName)),
		runtime:      runtime,
		identity:     identity,
		client:       client,
		store:        store,
		pending:      make(chan struct{}, 1),
		queued:       make(map[string]uint32),
		preparations: make(map[string]*preparation),
	}, nil
}

func (reporter *Reporter) Run(ctx context.Context) error {
	ticker := time.NewTicker(reportInterval)
	defer ticker.Stop()
	failures := reconnect.DefaultBackoff()
	retry := time.NewTimer(0)
	retry.Stop()
	defer retry.Stop()
	sample := true
	for {
		reporter.readQueued(ctx)
		if reporter.report(ctx, sample) {
			failures.Reset()
		} else {
			retry.Reset(failures.Next())
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
			sample = true
		case <-reporter.pending:
			sample = false
		case <-retry.C:
			sample = false
		}
	}
}

func (reporter *Reporter) Flush(ctx context.Context, assignment sandboxruntime.Assignment) {
	generation, err := assignmentGeneration(assignment.Generation)
	if err != nil {
		reporter.log.WarnContext(ctx, "Skipped the usage reading of an invalid assignment", "sandbox_id", assignment.SandboxID, "error", err)
		return
	}
	if reporter.readLifecycle(ctx, assignment.SandboxID, generation) {
		reporter.signal()
	}
}

func (reporter *Reporter) Sample(assignment sandboxruntime.Assignment) {
	generation, err := assignmentGeneration(assignment.Generation)
	if err != nil {
		reporter.log.Warn("Skipped the usage sample of an invalid assignment", "sandbox_id", assignment.SandboxID, "error", err)
		return
	}
	reporter.mu.Lock()
	reporter.queued[assignment.SandboxID] = generation
	reporter.mu.Unlock()
	reporter.signal()
}

func (reporter *Reporter) readQueued(ctx context.Context) {
	reporter.mu.Lock()
	queued := reporter.queued
	reporter.queued = make(map[string]uint32)
	reporter.mu.Unlock()
	for sandboxID, generation := range queued {
		reporter.readLifecycle(ctx, sandboxID, generation)
	}
}

func (reporter *Reporter) readLifecycle(ctx context.Context, sandboxID string, generation uint32) bool {
	err := reporter.read(ctx, sandboxID, generation, false)
	if err != nil && ctx.Err() == nil && !errors.Is(err, microvm.ErrNotFound) {
		reporter.log.WarnContext(
			ctx,
			"Failed to take a lifecycle usage reading",
			"sandbox_id", sandboxID,
			"assignment_generation", generation,
			"error", err,
		)
	}
	return err == nil
}

func (reporter *Reporter) signal() {
	select {
	case reporter.pending <- struct{}{}:
	default:
	}
}

func (reporter *Reporter) report(ctx context.Context, sample bool) bool {
	placements, err := listPlacements(ctx, reporter.client)
	if err != nil {
		if ctx.Err() == nil {
			reporter.log.WarnContext(ctx, "Failed to list placements for usage reporting", "error", err)
		}
		return false
	}
	if sample {
		reporter.samplePlacements(ctx, placements)
	}
	return reporter.deliverPending(ctx, placements)
}

func (reporter *Reporter) samplePlacements(ctx context.Context, placements []apiclient.MachineReportablePlacement) {
	var group errgroup.Group
	group.SetLimit(sampleParallelism)
	for _, placement := range placements {
		if ctx.Err() != nil {
			break
		}
		group.Go(func() error {
			if err := reporter.readPlacement(ctx, placement); err != nil && ctx.Err() == nil {
				reporter.log.WarnContext(
					ctx,
					"Failed to read sandbox usage",
					"sandbox_id", placement.SandboxId,
					"placement_id", placement.PlacementId,
					"error", err,
				)
			}
			return nil
		})
	}
	if err := group.Wait(); err != nil {
		reporter.log.WarnContext(ctx, "Failed to sample sandbox usage", "error", err)
	}
}

func (reporter *Reporter) readPlacement(ctx context.Context, placement apiclient.MachineReportablePlacement) error {
	generation, err := assignmentGeneration(placement.AssignmentGeneration)
	if err != nil {
		return err
	}
	err = reporter.read(ctx, placement.SandboxId, generation, true)
	if errors.Is(err, microvm.ErrNotFound) {
		return nil
	}
	return err
}

func (reporter *Reporter) read(ctx context.Context, sandboxID string, generation uint32, periodic bool) error {
	sample, err := reporter.runtime.UsageSample(ctx, sandboxID)
	if errors.Is(err, microvm.ErrNotFound) {
		if prepared, preparing := reporter.preparationSample(sandboxID, generation); preparing {
			sample, err = prepared, nil
		}
	}
	if err != nil {
		return fmt.Errorf("sample runtime: %w", err)
	}
	return reporter.save(ctx, sandboxID, generation, periodic, sample)
}

func (reporter *Reporter) save(
	ctx context.Context,
	sandboxID string,
	generation uint32,
	periodic bool,
	sample microvm.UsageSample,
) error {
	if sample.AssignmentGeneration != int(generation) {
		return nil
	}
	return reporter.store.SaveUsageReading(ctx, state.UsageReading{
		SandboxID: sandboxID, AssignmentGeneration: generation, Periodic: periodic, Sample: sample,
	})
}

func assignmentGeneration(generation int) (uint32, error) {
	if generation <= 0 || generation > math.MaxUint32 {
		return 0, fmt.Errorf("assignment generation %d is not positive", generation)
	}
	return uint32(generation), nil
}
