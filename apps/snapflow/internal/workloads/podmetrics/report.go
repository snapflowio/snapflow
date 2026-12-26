// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package podmetrics

import (
	"context"
	"slices"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const operationReport = "report workload metrics"

func (c *Collector) report(ctx context.Context) error {
	batches, oversized, err := control.ChunkByBudget(c.pending, c.reportLimit)
	if err != nil {
		return err
	}
	if len(oversized) > 0 {
		c.log.WarnContext(ctx, "Dropping workload metrics larger than one report allows", "samples", len(oversized), "budget", control.ReportBodyBudget)
	}
	for index, batch := range batches {
		response, err := c.client.ReportMachineWorkloadMetricsWithResponse(ctx, apiclient.WorkloadMetricsReport{Samples: batch})
		if err := apierror.CheckResponse(operationReport, response, err); err != nil {
			if !control.IsRefusal(err) {
				c.pending = slices.Concat(batches[index:]...)
				return err
			}
			c.log.WarnContext(ctx, "Dropping workload metrics the control plane refused", "samples", len(batch), "error", err)
		}
	}
	c.pending = nil
	return nil
}
