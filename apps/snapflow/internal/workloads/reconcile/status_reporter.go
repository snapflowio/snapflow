// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"slices"
	"sync/atomic"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	statusReportSchema         = "WorkloadObservedStatusReport"
	statusReportStatusProperty = "statuses"
)

type statusReporter struct {
	log         *slog.Logger
	client      *control.Client
	runtime     Inventory
	records     *records
	activity    *activity
	local       *LocalRuntimes
	document    func() *apiclient.MachineWorkloadDesiredState
	applied     *atomic.Int64
	reported    int64
	trigger     chan struct{}
	limit       int
	termination terminationLimits
}

func (reporter *statusReporter) request() {
	select {
	case reporter.trigger <- struct{}{}:
	default:
	}
}

func (reporter *statusReporter) run(ctx context.Context) {
	ticker := time.NewTicker(control.ReportInterval)
	defer ticker.Stop()
	changed := reporter.runtime.StatusChanged()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-reporter.trigger:
		case <-changed:
		}
		changed = reporter.runtime.StatusChanged()
		reporter.reportLogged(ctx)
	}
}

func (reporter *statusReporter) reportLogged(ctx context.Context) {
	if err := reporter.report(ctx); err != nil && ctx.Err() == nil {
		reporter.log.WarnContext(ctx, "Failed to report workload observed status", "error", err)
	}
}

func (reporter *statusReporter) report(ctx context.Context) error {
	document := reporter.document()
	if document == nil {
		return nil
	}
	statuses, err := reporter.collect(ctx, document)
	if err != nil {
		return err
	}
	applied := reporter.applied.Load()
	reports, err := reporter.chunk(ctx, applied, statuses)
	if err != nil {
		return err
	}
	if len(reports) == 0 && applied > reporter.reported {
		reports = append(reports, apiclient.WorkloadObservedStatusReport{
			DesiredStateRevision: applied, Statuses: []apiclient.WorkloadObservedStatus{},
		})
	}
	var failures []error
	for _, report := range reports {
		result, err := reportStatus(ctx, reporter.client, report)
		if err != nil {
			failures = append(failures, err)
			continue
		}
		reporter.reported = max(reporter.reported, report.DesiredStateRevision)
		reporter.apply(ctx, document.Revision, result)
	}
	return errors.Join(failures...)
}

func (reporter *statusReporter) collect(
	ctx context.Context,
	document *apiclient.MachineWorkloadDesiredState,
) ([]apiclient.WorkloadObservedStatus, error) {
	records := reporter.records.snapshot()
	converging := reporter.activity.convergingSnapshot()
	inventory, err := reporter.runtime.Inventory(ctx)
	if err != nil {
		return nil, fmt.Errorf("inspect runtime inventory: %w", err)
	}
	hosted := reporter.hosted(inventory)
	views := make([]workloadView, 0, len(document.Workloads)+len(hosted))
	for index := range document.Workloads {
		desired := &document.Workloads[index]
		workloadID := desired.WorkloadId.String()
		current, found := converging[workloadID]
		views = append(views, workloadView{
			workloadID: workloadID, desired: desired, runtime: hosted[workloadID], converging: found, inFlight: current,
		})
		delete(hosted, workloadID)
	}
	for _, workloadID := range slices.Sorted(maps.Keys(hosted)) {
		views = append(views, workloadView{workloadID: workloadID, runtime: hosted[workloadID]})
	}
	observedAt := time.Now()
	statuses := make([]apiclient.WorkloadObservedStatus, 0, len(views))
	for _, view := range views {
		if record, found := records[view.workloadID]; found {
			view.record = &record
		}
		if status, reportable := observedStatus(view, observedAt, reporter.termination); reportable {
			statuses = append(statuses, *status)
		}
	}
	return statuses, nil
}

func (reporter *statusReporter) hosted(inventory []microvm.Observation) map[string]*microvm.Observation {
	hosted := make(map[string]*microvm.Observation, len(inventory))
	for index := range inventory {
		observation := &inventory[index]
		if observation.ControlPlaneManaged && !reporter.local.isHeld(observation.ID) {
			hosted[observation.ID] = observation
		}
	}
	return hosted
}

func (reporter *statusReporter) apply(ctx context.Context, revision int64, result *apiclient.WorkloadObservedStatusReportResult) {
	for _, acknowledgement := range result.Acknowledgements {
		workloadID := acknowledgement.WorkloadId.String()
		reason := workload.Optional(acknowledgement.Reason)
		switch acknowledgement.Verdict {
		case apiclient.WorkloadObservedStatusVerdictStale:
			reporter.activity.suppress(workloadID, revision)
			reporter.log.InfoContext(
				ctx, "Control plane rejected a workload status; waiting for the next desired state",
				"workload_id", workloadID, "verdict", acknowledgement.Verdict, "reason", reason,
			)
		case apiclient.WorkloadObservedStatusVerdictInvalid:
			reporter.log.WarnContext(
				ctx, "Control plane found a workload status invalid",
				"workload_id", workloadID, "reason", reason,
			)
		case apiclient.WorkloadObservedStatusVerdictAccepted:
		}
	}
}

func (reporter *statusReporter) chunk(
	ctx context.Context,
	revision int64,
	statuses []apiclient.WorkloadObservedStatus,
) ([]apiclient.WorkloadObservedStatusReport, error) {
	chunks, oversized, err := control.ChunkByBudget(statuses, reporter.limit)
	if err != nil {
		return nil, fmt.Errorf("encode the workload observed statuses: %w", err)
	}
	for _, status := range oversized {
		reporter.log.WarnContext(ctx, "Skipped a workload status larger than one report allows",
			"workload_id", status.WorkloadId, "budget", control.ReportBodyBudget)
	}
	reports := make([]apiclient.WorkloadObservedStatusReport, 0, len(chunks))
	for _, chunk := range chunks {
		reports = append(reports, apiclient.WorkloadObservedStatusReport{DesiredStateRevision: revision, Statuses: chunk})
	}
	return reports, nil
}
