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
	"fmt"
	"math"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

var errNoContainers = errors.New("pod reported no containers")

func (c *Collector) sample(ctx context.Context) error {
	observations, err := c.runtime.Inventory(ctx)
	if err != nil {
		return fmt.Errorf("list workloads to sample: %w", err)
	}
	for _, observation := range observations {
		if !c.samples(observation) {
			continue
		}
		sample, err := c.sampleWorkload(ctx, observation)
		if err != nil {
			c.log.DebugContext(ctx, "Skipped a workload metric sample", "workload", observation.ID, "error", err)
			continue
		}
		c.enqueue(sample)
	}
	return nil
}

func (c *Collector) samples(observation microvm.Observation) bool {
	return observation.ControlPlaneManaged &&
		observation.Info.State == microvm.StateStarted &&
		!c.local.Local(observation.ID)
}

func (c *Collector) sampleWorkload(ctx context.Context, observation microvm.Observation) (apiclient.WorkloadMetricSample, error) {
	workloadID, err := uuid.Parse(observation.ID)
	if err != nil {
		return apiclient.WorkloadMetricSample{}, fmt.Errorf("parse workload id: %w", err)
	}
	stats, err := c.runtime.PodStats(ctx, observation.ID)
	if err != nil {
		return apiclient.WorkloadMetricSample{}, fmt.Errorf("read pod stats: %w", err)
	}
	if len(stats.Containers) == 0 {
		return apiclient.WorkloadMetricSample{}, errNoContainers
	}
	containers := make([]apiclient.ContainerMetricSample, len(stats.Containers))
	for index, container := range stats.Containers {
		containers[index] = containerSample(container)
	}
	return apiclient.WorkloadMetricSample{
		WorkloadId:           workloadID,
		AssignmentGeneration: observation.Identity.AssignmentGeneration,
		SampledAt:            time.Now().UTC(),
		Containers:           containers,
	}, nil
}

func (c *Collector) enqueue(sample apiclient.WorkloadMetricSample) {
	c.pending = append(c.pending, sample)
	if overflow := len(c.pending) - pendingReports*c.reportLimit; overflow > 0 {
		c.pending = c.pending[overflow:]
	}
}

func containerSample(stats microvm.ContainerStats) apiclient.ContainerMetricSample {
	return apiclient.ContainerMetricSample{
		Name:             stats.Name,
		CpuUsageMicros:   counter(stats.CPUUsageMicros),
		MemoryBytes:      counter(stats.MemoryBytes),
		MemoryLimitBytes: counter(stats.MemoryLimitBytes),
		BlockReadBytes:   counter(stats.BlockReadBytes),
		BlockWriteBytes:  counter(stats.BlockWriteBytes),
		NetworkRxBytes:   counter(stats.NetworkRxBytes),
		NetworkTxBytes:   counter(stats.NetworkTxBytes),
		Pids:             counter(stats.Pids),
	}
}

func counter(value uint64) int64 {
	if value > math.MaxInt64 {
		return math.MaxInt64
	}
	return int64(value)
}
