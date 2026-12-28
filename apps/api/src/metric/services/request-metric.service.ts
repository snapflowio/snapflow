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
import type { RequestMetricQuery } from '@snapflow/schemas/metric/schemas/metric-query.schema';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { Service } from '../../service/entities/service.entity';
import { REQUEST_METRIC_STEP_SECONDS } from '../constants/metric.constants';
import type {
	RequestMetricsDto,
	RequestMetricsReportDto,
} from '../dto/request-metrics.dto';
import { ServiceRequestMetric } from '../entities/service-request-metric.entity';
import { metricWindow } from '../utils/metric-window.util';
import {
	requestMetrics,
	requestMetricWindow,
} from '../utils/request-metrics.util';

@Injectable()
export class RequestMetricService {
	private readonly retentionHours: number;

	constructor(
		private readonly entityManager: EntityManager,
		config: TypedConfigService
	) {
		this.retentionHours = config.getOrThrow('metrics.retentionHours');
	}

	async ingest({
		reporterId,
		samples,
	}: RequestMetricsReportDto): Promise<void> {
		const manager = this.entityManager.fork();
		const services = await manager.find(
			Service,
			{ id: { $in: samples.map(({ serviceId }) => serviceId) } },
			{ fields: ['id'] }
		);
		const serviceIds = new Set(services.map(({ id }) => id));
		const rows = samples
			.filter(({ serviceId }) => serviceIds.has(serviceId))
			.map((sample) => ({
				...sample,
				startedAt: new Date(sample.startedAt),
				reporterId,
			}));
		if (rows.length === 0) return;
		await manager
			.createQueryBuilder(ServiceRequestMetric)
			.insert(rows)
			.onConflict(['serviceId', 'startedAt', 'reporterId'])
			.ignore()
			.execute('run');
	}

	async read(
		serviceId: string,
		{ since }: RequestMetricQuery
	): Promise<RequestMetricsDto> {
		const now = new Date();
		const window = requestMetricWindow(
			metricWindow(
				since,
				now,
				this.retentionHours,
				REQUEST_METRIC_STEP_SECONDS
			),
			now
		);
		const rows = await this.entityManager.fork().find(ServiceRequestMetric, {
			serviceId,
			startedAt: { $gte: new Date(window.startMilliseconds) },
		});
		return requestMetrics(rows, window);
	}
}
