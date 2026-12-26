/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { MetricQuery } from '@snapflow/schemas/metric/schemas/metric-query.schema';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { WORKLOAD_METRIC_STEP_SECONDS } from '../constants/metric.constants';
import type { WorkloadMetricsDto } from '../dto/workload-metrics.dto';
import { metricSamples } from '../queries/workload-metric-sample.query';
import { type MetricWorkload, metricSeries } from '../utils/metric-series.util';
import { metricWindow, previousStepStart } from '../utils/metric-window.util';

@Injectable()
export class MetricReaderService {
	private readonly retentionHours: number;

	constructor(
		private readonly entityManager: EntityManager,
		config: TypedConfigService
	) {
		this.retentionHours = config.getOrThrow('metrics.retentionHours');
	}

	async read(
		workloads: readonly MetricWorkload[],
		query: MetricQuery
	): Promise<WorkloadMetricsDto> {
		const { start, stepSeconds } = metricWindow(
			query.since,
			new Date(),
			this.retentionHours,
			WORKLOAD_METRIC_STEP_SECONDS
		);
		const samples =
			workloads.length === 0
				? []
				: await metricSamples(this.entityManager.fork(), {
						workloadIds: workloads.map(({ id }) => id),
						container: query.container,
						since: previousStepStart(start, stepSeconds),
						stepSeconds,
					});
		return {
			intervalSeconds: stepSeconds,
			series: metricSeries(workloads, samples, start),
		};
	}
}
