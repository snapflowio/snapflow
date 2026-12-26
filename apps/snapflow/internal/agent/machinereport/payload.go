// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package machinereport

import (
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/snapflow/internal/agent/doctor"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	diagnosticsSchema     = "MachineDiagnostics"
	diagnosticCheckSchema = "MachineDiagnosticCheck"
	paymentHoldsSchema    = "MachinePaymentHolds"
	paymentHoldSchema     = "MachinePaymentHold"
	checksProperty        = "checks"
	holdsProperty         = "holds"
	detailProperty        = "detail"
	remediationProperty   = "remediation"
)

type reportLimits struct {
	checks           int
	checkDetail      int
	checkRemediation int
	holds            int
	holdDetail       int
}

func resolveReportLimits() (reportLimits, error) {
	checks, checksErr := apivalidation.MaximumItems(diagnosticsSchema, checksProperty)
	checkDetail, checkDetailErr := apivalidation.MaximumLength(diagnosticCheckSchema, detailProperty)
	checkRemediation, checkRemediationErr := apivalidation.MaximumLength(diagnosticCheckSchema, remediationProperty)
	holds, holdsErr := apivalidation.MaximumItems(paymentHoldsSchema, holdsProperty)
	holdDetail, holdDetailErr := apivalidation.MaximumLength(paymentHoldSchema, detailProperty)
	if err := errors.Join(checksErr, checkDetailErr, checkRemediationErr, holdsErr, holdDetailErr); err != nil {
		return reportLimits{}, err
	}
	return reportLimits{
		checks: checks, checkDetail: checkDetail, checkRemediation: checkRemediation, holds: holds, holdDetail: holdDetail,
	}, nil
}

func apiDiagnosticStatuses() map[doctor.CheckStatus]apiclient.MachineDiagnosticStatus {
	return map[doctor.CheckStatus]apiclient.MachineDiagnosticStatus{
		doctor.CheckPassed:  apiclient.MachineDiagnosticStatusOk,
		doctor.CheckPending: apiclient.MachineDiagnosticStatusPending,
		doctor.CheckFailed:  apiclient.MachineDiagnosticStatusFailed,
	}
}

func diagnosticsReport(
	diagnosis doctor.Diagnosis,
	checkedAt time.Time,
	limits reportLimits,
) (apiclient.MachineDiagnostics, int, error) {
	statuses := apiDiagnosticStatuses()
	checks := make([]apiclient.MachineDiagnosticCheck, 0, len(diagnosis.Checks))
	for _, check := range diagnosis.Checks {
		status, found := statuses[check.Status]
		if !found {
			return apiclient.MachineDiagnostics{}, 0, fmt.Errorf("unsupported doctor check status %q", check.Status)
		}
		reported := apiclient.MachineDiagnosticCheck{
			Name: check.Name, Status: status, Required: check.Required, Detail: workload.BoundedReason(check.Detail, limits.checkDetail),
		}
		if check.Remediation != "" {
			remediation := workload.BoundedReason(check.Remediation, limits.checkRemediation)
			reported.Remediation = &remediation
		}
		checks = append(checks, reported)
	}
	bounded, err := control.WithinBudget(checks, limits.checks)
	if err != nil {
		return apiclient.MachineDiagnostics{}, 0, fmt.Errorf("bound the diagnostic checks: %w", err)
	}
	report := apiclient.MachineDiagnostics{Ready: diagnosis.Ready, Checks: bounded, CheckedAt: checkedAt.UTC()}
	return report, len(checks) - len(bounded), nil
}

func paymentHoldsReport(
	holds []state.WorkloadPaymentHold,
	observedAt time.Time,
	limits reportLimits,
) (apiclient.MachinePaymentHolds, int, error) {
	reported := make([]apiclient.MachinePaymentHold, 0, len(holds))
	for _, hold := range holds {
		reason := apiclient.MachinePaymentHoldReason(hold.Reason)
		if !reason.Valid() {
			return apiclient.MachinePaymentHolds{}, 0, fmt.Errorf("workload %s is held for unknown reason %q", hold.WorkloadID, hold.Reason)
		}
		workloadID, err := uuid.Parse(hold.WorkloadID)
		if err != nil {
			return apiclient.MachinePaymentHolds{}, 0, fmt.Errorf("held workload id %q: %w", hold.WorkloadID, err)
		}
		reported = append(reported, apiclient.MachinePaymentHold{
			WorkloadId: workloadID, Reason: reason, Detail: workload.BoundedReason(hold.Detail, limits.holdDetail), HeldAt: hold.HeldAt.UTC(),
		})
	}
	slices.SortStableFunc(reported, func(left, right apiclient.MachinePaymentHold) int {
		return left.HeldAt.Compare(right.HeldAt)
	})
	bounded, err := control.WithinBudget(reported, limits.holds)
	if err != nil {
		return apiclient.MachinePaymentHolds{}, 0, fmt.Errorf("bound the payment holds: %w", err)
	}
	return apiclient.MachinePaymentHolds{Holds: bounded, ObservedAt: observedAt.UTC()}, len(reported) - len(bounded), nil
}

func benchmarkReport(report doctor.BenchmarkReport) apiclient.MachineLocalBenchmark {
	return apiclient.MachineLocalBenchmark{
		Schema:                     report.Schema,
		RecordedAt:                 report.RecordedAt.UTC(),
		Architecture:               report.Architecture,
		Kernel:                     report.Kernel,
		LogicalCpus:                report.LogicalCPUs,
		Samples:                    report.Samples,
		ReleaseVersion:             report.ReleaseVersion,
		ReleaseBundleDigest:        report.ReleaseBundleDigest,
		ReleaseAssetBytes:          report.ReleaseAssetBytes,
		CacheState:                 report.CacheState,
		ReleaseVerificationNanos:   distribution(report.ReleaseVerificationNanos),
		StorageWriteBytesPerSecond: distribution(report.StorageWriteBytesPerSec),
		StorageReadBytesPerSecond:  distribution(report.StorageReadBytesPerSec),
		ApiHealthLatencyNanos:      distribution(report.APIHealthLatencyNanos),
	}
}

func distribution(measured doctor.Distribution) apiclient.MachineMeasurementDistribution {
	return apiclient.MachineMeasurementDistribution{P50: measured.P50, P95: measured.P95, P99: measured.P99}
}
