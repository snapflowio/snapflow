/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MICROSECONDS_PER_MILLISECOND } from '@snapflow/schemas/common/constants/time.constants';
import { PERCENT } from '../constants/metric.constants';
import type {
	ContainerMetricPointDto,
	ContainerMetricSeriesDto,
} from '../dto/workload-metrics.dto';
import type { MetricStep } from '../queries/workload-metric-sample.query';

export interface MetricWorkload {
	id: string;
	replicaIndex: number;
}

export function metricSeries(
	workloads: readonly MetricWorkload[],
	samples: readonly MetricStep[],
	start: Date
): ContainerMetricSeriesDto[] {
	const replicas = new Map(
		workloads.map(({ id, replicaIndex }) => [id, replicaIndex])
	);
	const series = new Map<string, ContainerMetricSeriesDto>();
	let previous: MetricStep | undefined;
	for (const sample of samples) {
		const cpuPercent = cpuPercentSince(previous, sample);
		previous = sample;
		if (cpuPercent === null || sample.sampledAt < start) continue;
		const key = `${sample.workloadId}/${sample.container}`;
		const current = series.get(key) ?? {
			workloadId: sample.workloadId,
			replicaIndex: replicas.get(sample.workloadId) ?? 0,
			container: sample.container,
			points: [],
		};
		current.points.push(metricPoint(sample, cpuPercent));
		series.set(key, current);
	}
	return [...series.values()];
}

function metricPoint(
	sample: MetricStep,
	cpuPercent: number
): ContainerMetricPointDto {
	return {
		time: sample.sampledAt.toISOString(),
		cpuPercent,
		memoryBytes: sample.memoryBytes,
		memoryLimitBytes: sample.memoryLimitBytes,
		blockReadBytes: sample.blockReadBytes,
		blockWriteBytes: sample.blockWriteBytes,
		networkRxBytes: sample.networkRxBytes,
		networkTxBytes: sample.networkTxBytes,
		pids: sample.pids,
	};
}

function cpuPercentSince(
	previous: MetricStep | undefined,
	sample: MetricStep
): number | null {
	if (
		previous?.workloadId !== sample.workloadId ||
		previous.container !== sample.container ||
		sample.cpuUsageMicros < previous.cpuUsageMicros
	) {
		return null;
	}
	const elapsedMicros =
		(sample.sampledAt.getTime() - previous.sampledAt.getTime()) *
		MICROSECONDS_PER_MILLISECOND;
	if (elapsedMicros <= 0) return null;
	return (
		((sample.cpuUsageMicros - previous.cpuUsageMicros) / elapsedMicros) *
		PERCENT
	);
}
