// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package podmetrics

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	componentName         = "pod_metrics"
	sampleInterval        = 30 * time.Second
	reportSchema          = "WorkloadMetricsReport"
	reportSamplesProperty = "samples"
	pendingReports        = 4
)

type Runtime interface {
	Inventory(ctx context.Context) ([]microvm.Observation, error)
	PodStats(ctx context.Context, id string) (microvm.PodStats, error)
}

type LocalWorkloads interface {
	Local(workloadID string) bool
}

type Dependencies struct {
	Runtime Runtime
	Local   LocalWorkloads
	Client  *control.Client
}

type Collector struct {
	log         *slog.Logger
	runtime     Runtime
	local       LocalWorkloads
	client      *control.Client
	reportLimit int
	pending     []apiclient.WorkloadMetricSample
}

func New(deps Dependencies) (*Collector, error) {
	if deps.Runtime == nil || deps.Local == nil || deps.Client == nil {
		return nil, errors.New("pod metrics need the workload runtime, the local workloads and the control-plane client")
	}
	reportLimit, err := apivalidation.MaximumItems(reportSchema, reportSamplesProperty)
	if err != nil {
		return nil, err
	}
	return &Collector{
		log:         slog.Default().With(slog.String("component", componentName)),
		runtime:     deps.Runtime,
		local:       deps.Local,
		client:      deps.Client,
		reportLimit: reportLimit,
	}, nil
}

func (c *Collector) Run(ctx context.Context) error {
	ticker := time.NewTicker(sampleInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
		if err := c.sample(ctx); err != nil && ctx.Err() == nil {
			c.log.WarnContext(ctx, "Could not sample workload containers", "error", err)
		}
		if err := c.report(ctx); err != nil && ctx.Err() == nil {
			c.log.WarnContext(ctx, "Could not report workload metrics", "pending", len(c.pending), "error", err)
		}
	}
}
