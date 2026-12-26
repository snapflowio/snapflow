// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package machinereport

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/snapflowio/snapflow/internal/agent/doctor"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
)

const (
	checkInterval       = 30 * time.Second
	diagnosticsInterval = 15 * time.Minute
	refreshInterval     = time.Hour
	diagnosticsTimeout  = 2 * time.Minute
)

type Store interface {
	LoadPaymentHolds(ctx context.Context) ([]state.WorkloadPaymentHold, error)
	LoadTrafficMonth(ctx context.Context) (state.TrafficMonth, bool, error)
}

type Dependencies struct {
	Client *control.Client
	Store  Store
	Config *config.Config
}

type sent struct {
	fingerprint string
	at          time.Time
}

func (last sent) due(fingerprint string, now time.Time, refresh bool) bool {
	return fingerprint != last.fingerprint || (refresh && now.Sub(last.at) >= refreshInterval)
}

type Reporter struct {
	log         *slog.Logger
	deps        Dependencies
	limits      reportLimits
	diagnosedAt time.Time
	diagnosis   doctor.Diagnosis
	diagnostics sent
	holds       sent
	benchmark   sent
	traffic     sent
}

func New(deps Dependencies) (*Reporter, error) {
	limits, err := resolveReportLimits()
	if err != nil {
		return nil, err
	}
	return &Reporter{log: slog.Default(), deps: deps, limits: limits}, nil
}

func (reporter *Reporter) Run(ctx context.Context) error {
	ticker := time.NewTicker(checkInterval)
	defer ticker.Stop()
	for {
		reporter.report(ctx)
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (reporter *Reporter) report(ctx context.Context) {
	now := time.Now()
	reporter.warn(ctx, "payment holds", reporter.reportHolds(ctx, now))
	reporter.warn(ctx, "benchmark", reporter.reportBenchmark(ctx, now))
	reporter.warn(ctx, "traffic", reporter.reportTraffic(ctx, now))
	if reporter.diagnosedAt.IsZero() || now.Sub(reporter.diagnosedAt) >= diagnosticsInterval {
		reporter.diagnose(ctx, now)
	}
	reporter.warn(ctx, "diagnostics", reporter.reportDiagnostics(ctx, now))
}

func (reporter *Reporter) diagnose(ctx context.Context, now time.Time) {
	diagnoseContext, cancel := context.WithTimeout(ctx, diagnosticsTimeout)
	defer cancel()
	reporter.diagnosis = doctor.CheckMachine(diagnoseContext, doctor.DiagnoseConfig{Config: reporter.deps.Config})
	reporter.diagnosedAt = now
}

func (reporter *Reporter) reportHolds(ctx context.Context, now time.Time) error {
	holds, err := reporter.deps.Store.LoadPaymentHolds(ctx)
	if err != nil {
		return err
	}
	fingerprint, err := fingerprintOf(holds)
	if err != nil || !reporter.holds.due(fingerprint, now, true) {
		return err
	}
	payload, omitted, err := paymentHoldsReport(holds, now, reporter.limits)
	if err != nil {
		return err
	}
	reporter.omitted(ctx, "payment holds", omitted)
	if err := reportPaymentHolds(ctx, reporter.deps.Client, payload); err != nil {
		return err
	}
	reporter.holds = sent{fingerprint: fingerprint, at: now}
	return nil
}

func (reporter *Reporter) reportBenchmark(ctx context.Context, now time.Time) error {
	report, err := doctor.LoadBenchmark(reporter.deps.Config)
	if err != nil || report == nil {
		return err
	}
	fingerprint, err := fingerprintOf(report)
	if err != nil || !reporter.benchmark.due(fingerprint, now, false) {
		return err
	}
	if err := reportLocalBenchmark(ctx, reporter.deps.Client, benchmarkReport(*report)); err != nil {
		return err
	}
	reporter.benchmark = sent{fingerprint: fingerprint, at: now}
	return nil
}

func (reporter *Reporter) reportDiagnostics(ctx context.Context, now time.Time) error {
	fingerprint, err := fingerprintOf(reporter.diagnosis)
	if err != nil || !reporter.diagnostics.due(fingerprint, now, true) {
		return err
	}
	payload, omitted, err := diagnosticsReport(reporter.diagnosis, reporter.diagnosedAt, reporter.limits)
	if err != nil {
		return err
	}
	reporter.omitted(ctx, "diagnostic checks", omitted)
	if err := reportDiagnostics(ctx, reporter.deps.Client, payload); err != nil {
		return err
	}
	reporter.diagnostics = sent{fingerprint: fingerprint, at: now}
	return nil
}

func (reporter *Reporter) omitted(ctx context.Context, report string, count int) {
	if count > 0 {
		reporter.log.WarnContext(ctx, "Left machine "+report+" that exceed the API report limits out of the report", "omitted", count)
	}
}

func (reporter *Reporter) warn(ctx context.Context, report string, err error) {
	if err != nil && ctx.Err() == nil {
		reporter.log.WarnContext(ctx, "Failed to report the machine's "+report, "error", err)
	}
}

func fingerprintOf(content any) (string, error) {
	encoded, err := json.Marshal(content)
	if err != nil {
		return "", fmt.Errorf("fingerprint a machine report: %w", err)
	}
	return string(encoded), nil
}
