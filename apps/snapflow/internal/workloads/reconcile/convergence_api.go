// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"fmt"
	"slices"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	fetchSecretsOperation = "fetch workload secrets"
	reportStatusOperation = "report workload observed status"
)

func fetchSecrets(
	ctx context.Context,
	client *control.Client,
	assignment vmruntime.Assignment,
	specGeneration int,
) (*apiclient.WorkloadSecrets, error) {
	response, err := client.GetMachineWorkloadSecretsWithResponse(
		ctx,
		assignment.WorkloadID,
		&apiclient.GetMachineWorkloadSecretsParams{
			AssignmentGeneration: assignment.Generation,
			SpecGeneration:       specGeneration,
		},
	)
	secrets, err := apierror.Decode(
		fetchSecretsOperation, response, err, (*apiclient.GetMachineWorkloadSecretsResult).GetJSON200,
	)
	if err != nil {
		return nil, err
	}
	if secrets.WorkloadId.String() != assignment.WorkloadID ||
		secrets.AssignmentGeneration != assignment.Generation ||
		secrets.SpecGeneration != specGeneration {
		workload.ClearSecrets(secrets.Env)
		return nil, fmt.Errorf("fetch workload secrets: API delivered the secrets of another workload generation")
	}
	return secrets, nil
}

func RestartSecrets(client *control.Client, store RecordStore) microvm.SecretEnvSource {
	return func(ctx context.Context, workloadID string) (map[string]string, error) {
		convergences, err := store.LoadWorkloadConvergences(ctx)
		if err != nil {
			return nil, err
		}
		index := slices.IndexFunc(convergences, func(record state.WorkloadConvergence) bool { return record.WorkloadID == workloadID })
		if index < 0 {
			return nil, fmt.Errorf("workload %s has no recorded convergence", workloadID)
		}
		record := convergences[index]
		secrets, err := fetchSecrets(
			ctx, client,
			vmruntime.Assignment{WorkloadID: workloadID, Generation: record.AssignmentGeneration},
			record.ObservedSpecGeneration,
		)
		if err != nil {
			return nil, err
		}
		return vmruntime.SecretEnvironment(secrets), nil
	}
}

func reportStatus(
	ctx context.Context,
	client *control.Client,
	report apiclient.WorkloadObservedStatusReport,
) (*apiclient.WorkloadObservedStatusReportResult, error) {
	response, err := client.ReportMachineObservedStatusWithResponse(ctx, report)
	return apierror.Decode(
		reportStatusOperation, response, err, (*apiclient.ReportMachineObservedStatusResult).GetJSON200,
	)
}
