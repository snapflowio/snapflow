// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	statusReportSchema         = "SandboxObservedStatusReport"
	statusReportStatusProperty = "statuses"
	reportEnvelopeAllowance    = 256
	statusSeparatorAllowance   = 2
)

type statusReporter struct {
	log      *slog.Logger
	client   *control.Client
	runtime  Inventory
	records  *records
	activity *activity
	local    *LocalRuntimes
	document func() *apiclient.MachineSandboxDesiredState
	trigger  chan struct{}
	limit    int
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
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-reporter.trigger:
		}
		reporter.reportLogged(ctx)
	}
}

func (reporter *statusReporter) reportLogged(ctx context.Context) {
	if err := reporter.report(ctx); err != nil && ctx.Err() == nil {
		reporter.log.WarnContext(ctx, "Failed to report sandbox observed status", "error", err)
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
	reports, err := reporter.chunk(ctx, document.Revision, statuses)
	if err != nil {
		return err
	}
	var failures []error
	for _, report := range reports {
		result, err := reportStatus(ctx, reporter.client, report)
		if err != nil {
			failures = append(failures, err)
			continue
		}
		reporter.apply(ctx, document.Revision, result)
	}
	return errors.Join(failures...)
}

func (reporter *statusReporter) collect(
	ctx context.Context,
	document *apiclient.MachineSandboxDesiredState,
) ([]apiclient.SandboxObservedStatus, error) {
	records := reporter.records.snapshot()
	converging := reporter.activity.convergingSnapshot()
	inventory, err := reporter.runtime.Inventory(ctx)
	if err != nil {
		return nil, fmt.Errorf("inspect runtime inventory: %w", err)
	}
	hosted := reporter.hosted(inventory)
	views := make([]sandboxView, 0, len(document.Sandboxes)+len(hosted))
	for index := range document.Sandboxes {
		desired := &document.Sandboxes[index]
		sandboxID := desired.SandboxId.String()
		current, found := converging[sandboxID]
		views = append(views, sandboxView{
			sandboxID: sandboxID, desired: desired, runtime: hosted[sandboxID], converging: found, inFlight: current,
		})
		delete(hosted, sandboxID)
	}
	for _, sandboxID := range slices.Sorted(maps.Keys(hosted)) {
		views = append(views, sandboxView{sandboxID: sandboxID, runtime: hosted[sandboxID]})
	}
	observedAt := time.Now()
	statuses := make([]apiclient.SandboxObservedStatus, 0, len(views))
	for _, view := range views {
		if record, found := records[view.sandboxID]; found {
			view.record = &record
		}
		if status, reportable := observedStatus(view, observedAt); reportable {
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

func (reporter *statusReporter) apply(ctx context.Context, revision int64, result *apiclient.SandboxObservedStatusReportResult) {
	for _, acknowledgement := range result.Acknowledgements {
		sandboxID := acknowledgement.SandboxId.String()
		reason := workload.Optional(acknowledgement.Reason)
		switch acknowledgement.Verdict {
		case apiclient.SandboxObservedStatusVerdictStale:
			reporter.activity.suppress(sandboxID, revision)
			reporter.log.InfoContext(
				ctx, "Control plane rejected a sandbox status; waiting for the next desired state",
				"sandbox_id", sandboxID, "verdict", acknowledgement.Verdict, "reason", reason,
			)
		case apiclient.SandboxObservedStatusVerdictInvalid:
			reporter.log.WarnContext(
				ctx, "Control plane found a sandbox status invalid",
				"sandbox_id", sandboxID, "reason", reason,
			)
		case apiclient.SandboxObservedStatusVerdictAccepted:
		}
	}
}

func (reporter *statusReporter) chunk(
	ctx context.Context,
	revision int64,
	statuses []apiclient.SandboxObservedStatus,
) ([]apiclient.SandboxObservedStatusReport, error) {
	var reports []apiclient.SandboxObservedStatusReport
	var current []apiclient.SandboxObservedStatus
	size := reportEnvelopeAllowance
	for _, status := range statuses {
		encoded, err := json.Marshal(status)
		if err != nil {
			return nil, fmt.Errorf("encode sandbox %s observed status: %w", status.SandboxId, err)
		}
		statusSize := len(encoded) + statusSeparatorAllowance
		if reportEnvelopeAllowance+statusSize > control.ReportBodyBudget {
			reporter.log.WarnContext(ctx, "Skipped a sandbox status larger than one report allows",
				"sandbox_id", status.SandboxId, "bytes", statusSize, "budget", control.ReportBodyBudget)
			continue
		}
		if len(current) == reporter.limit || (len(current) > 0 && size+statusSize > control.ReportBodyBudget) {
			reports = append(reports, apiclient.SandboxObservedStatusReport{DesiredStateRevision: revision, Statuses: current})
			current, size = nil, reportEnvelopeAllowance
		}
		current = append(current, status)
		size += statusSize
	}
	if len(current) > 0 {
		reports = append(reports, apiclient.SandboxObservedStatusReport{DesiredStateRevision: revision, Statuses: current})
	}
	return reports, nil
}
