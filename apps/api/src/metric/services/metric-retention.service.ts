/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityClass } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { pruneInBatches } from '../../infra/database/utils/batched-prune.util';
import { METRIC_RETENTION } from '../constants/metric.constants';
import { ServiceRequestMetric } from '../entities/service-request-metric.entity';
import { WorkloadMetricSample } from '../entities/workload-metric-sample.entity';

@Injectable()
export class MetricRetentionService {
	private readonly logger = new Logger(MetricRetentionService.name);
	private readonly retentionHours: number;

	constructor(
		private readonly entityManager: EntityManager,
		config: TypedConfigService
	) {
		this.retentionHours = config.getOrThrow('metrics.retentionHours');
	}

	async prune(): Promise<void> {
		await this.pruneExpired(WorkloadMetricSample, 'sampledAt');
		await this.pruneExpired(ServiceRequestMetric, 'startedAt');
	}

	private async pruneExpired<Entity extends object>(
		entity: EntityClass<Entity>,
		timeColumn: keyof Entity & string
	): Promise<void> {
		const pruned = await pruneInBatches(this.entityManager.fork(), {
			entity,
			where: `target."${timeColumn}" < transaction_timestamp() - (? * interval '1 hour')`,
			bindings: [this.retentionHours],
			batchSize: METRIC_RETENTION.BATCH_SIZE,
			maximumBatches: METRIC_RETENTION.MAXIMUM_BATCHES,
		});
		if (pruned > 0) {
			this.logger.log(`Pruned ${pruned} expired rows of ${entity.name}`);
		}
	}
}
