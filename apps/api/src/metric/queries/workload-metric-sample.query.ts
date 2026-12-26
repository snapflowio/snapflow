/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import type { WorkloadMetricSampleDto } from '../dto/machine-workload-metrics.dto';
import { WorkloadMetricSample } from '../entities/workload-metric-sample.entity';

const SAMPLE_UNIQUE_COLUMNS = ['workloadId', 'container', 'sampledAt'] as const;

export interface MetricSampleFilter {
	workloadIds: readonly string[];
	container?: string;
	since: Date;
	stepSeconds: number;
}

export type MetricStep = Omit<WorkloadMetricSample, 'id'>;

type MetricStepRow = Omit<MetricStep, 'sampledAt'> & {
	sampledAt: string | Date;
};

const metricStepsSql = (byContainer: boolean) => `
	SELECT DISTINCT ON ("workloadId", container, step)
		"workloadId",
		container,
		"sampledAt",
		"cpuUsageMicros"::float8 AS "cpuUsageMicros",
		round(avg("memoryBytes") OVER (PARTITION BY "workloadId", container, step))::float8 AS "memoryBytes",
		"memoryLimitBytes"::float8 AS "memoryLimitBytes",
		"blockReadBytes"::float8 AS "blockReadBytes",
		"blockWriteBytes"::float8 AS "blockWriteBytes",
		"networkRxBytes"::float8 AS "networkRxBytes",
		"networkTxBytes"::float8 AS "networkTxBytes",
		pids::float8 AS pids
	FROM (
		SELECT *, floor(extract(epoch FROM "sampledAt") / ?) AS step
		FROM workload_metric_sample
		WHERE "workloadId" = ANY(ARRAY[?]::varchar[])
		  AND "sampledAt" >= ?
		  ${byContainer ? 'AND container = ?' : ''}
	) sample
	ORDER BY "workloadId", container, step, "sampledAt" DESC`;

export async function assignedMetricSamples(
	manager: EntityManager,
	machineId: string,
	samples: readonly WorkloadMetricSampleDto[]
): Promise<WorkloadMetricSampleDto[]> {
	const placements = await manager.find(
		WorkloadPlacement,
		{
			machineId,
			$or: samples.map(({ workloadId, assignmentGeneration }) => ({
				workloadId,
				assignmentGeneration,
			})),
		},
		{ fields: ['workloadId', 'assignmentGeneration'] }
	);
	const assigned = new Set(
		placements.map(
			({ workloadId, assignmentGeneration }) =>
				`${workloadId}:${assignmentGeneration}`
		)
	);
	return samples.filter(({ workloadId, assignmentGeneration }) =>
		assigned.has(`${workloadId}:${assignmentGeneration}`)
	);
}

export async function insertMetricSamples(
	manager: EntityManager,
	rows: readonly Omit<WorkloadMetricSample, 'id'>[]
): Promise<void> {
	if (rows.length === 0) return;
	await manager
		.createQueryBuilder(WorkloadMetricSample)
		.insert([...rows])
		.onConflict([...SAMPLE_UNIQUE_COLUMNS])
		.ignore()
		.execute('run');
}

export async function metricSamples(
	manager: EntityManager,
	{ workloadIds, container, since, stepSeconds }: MetricSampleFilter
): Promise<MetricStep[]> {
	const rows = await manager.execute<MetricStepRow[]>(
		metricStepsSql(container !== undefined),
		[
			stepSeconds,
			[...workloadIds],
			since,
			...(container === undefined ? [] : [container]),
		]
	);
	return rows.map(({ sampledAt, ...step }) => ({
		...step,
		sampledAt: new Date(sampledAt),
	}));
}
