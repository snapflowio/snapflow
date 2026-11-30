// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostreport

import (
	"context"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const (
	reportDiagnosticsOperation  = "report the machine's diagnostics"
	reportPaymentHoldsOperation = "report the machine's payment holds"
	reportBenchmarkOperation    = "report the machine's benchmark"
)

func reportDiagnostics(ctx context.Context, client *control.Client, diagnostics apiclient.MachineDiagnostics) error {
	ctx, cancel := context.WithTimeout(ctx, control.RequestTimeout)
	defer cancel()
	response, err := client.ReportMachineDiagnosticsWithResponse(ctx, diagnostics)
	return apierror.CheckResponse(reportDiagnosticsOperation, response, err)
}

func reportPaymentHolds(ctx context.Context, client *control.Client, holds apiclient.MachinePaymentHolds) error {
	ctx, cancel := context.WithTimeout(ctx, control.RequestTimeout)
	defer cancel()
	response, err := client.ReportMachinePaymentHoldsWithResponse(ctx, holds)
	return apierror.CheckResponse(reportPaymentHoldsOperation, response, err)
}

func reportLocalBenchmark(ctx context.Context, client *control.Client, benchmark apiclient.MachineLocalBenchmark) error {
	ctx, cancel := context.WithTimeout(ctx, control.RequestTimeout)
	defer cancel()
	response, err := client.ReportMachineLocalBenchmarkWithResponse(ctx, benchmark)
	return apierror.CheckResponse(reportBenchmarkOperation, response, err)
}

func reportTraffic(ctx context.Context, client *control.Client, traffic apiclient.MachineTrafficReport) error {
	ctx, cancel := context.WithTimeout(ctx, control.RequestTimeout)
	defer cancel()
	response, err := client.ReportMachineTrafficWithResponse(ctx, traffic)
	return apierror.CheckResponse(reportTrafficOperation, response, err)
}
