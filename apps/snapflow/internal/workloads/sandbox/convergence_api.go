// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"fmt"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	fetchSecretsOperation = "fetch sandbox secrets"
	reportStatusOperation = "report sandbox observed status"
)

func fetchSecrets(
	ctx context.Context,
	client *control.Client,
	assignment sandboxruntime.Assignment,
	specGeneration int,
) (*apiclient.SandboxSecrets, error) {
	response, err := client.GetMachineSandboxSecretsWithResponse(
		ctx,
		assignment.SandboxID,
		&apiclient.GetMachineSandboxSecretsParams{
			AssignmentGeneration: assignment.Generation,
			SpecGeneration:       specGeneration,
		},
	)
	secrets, err := apierror.Decode(
		fetchSecretsOperation, response, err, (*apiclient.GetMachineSandboxSecretsResult).GetJSON200,
	)
	if err != nil {
		return nil, err
	}
	if secrets.SandboxId.String() != assignment.SandboxID ||
		secrets.AssignmentGeneration != assignment.Generation ||
		secrets.SpecGeneration != specGeneration {
		workload.ClearSecrets(secrets.Env)
		return nil, fmt.Errorf("fetch sandbox secrets: API delivered the secrets of another sandbox generation")
	}
	return secrets, nil
}

func reportStatus(
	ctx context.Context,
	client *control.Client,
	report apiclient.SandboxObservedStatusReport,
) (*apiclient.SandboxObservedStatusReportResult, error) {
	response, err := client.ReportMachineObservedStatusWithResponse(ctx, report)
	return apierror.Decode(
		reportStatusOperation, response, err, (*apiclient.ReportMachineObservedStatusResult).GetJSON200,
	)
}
