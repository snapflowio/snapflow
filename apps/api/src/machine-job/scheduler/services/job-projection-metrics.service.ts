/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	Injectable,
	type OnApplicationBootstrap,
	type OnModuleDestroy,
} from '@nestjs/common';
import type { BatchObservableCallback } from '@opentelemetry/api';
import {
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import { failedJobProjections } from '../../queries/failed-projection.query';

const projectionInstruments = lazyInstrument((meter) => ({
	meter,
	failed: meter.createObservableGauge(
		METRIC_NAME.MACHINE_JOB_PROJECTIONS_FAILED,
		{
			description:
				'Finished machine jobs whose result could not be applied to its resource within the retry window',
			unit: METRIC_UNIT.JOBS,
		}
	),
}));

@Injectable()
export class JobProjectionMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	constructor(private readonly entityManager: EntityManager) {}

	private readonly observe: BatchObservableCallback = async (result) => {
		result.observe(
			projectionInstruments().failed,
			await failedJobProjections(this.entityManager.fork())
		);
	};

	onApplicationBootstrap(): void {
		const { meter, failed } = projectionInstruments();
		meter.addBatchObservableCallback(this.observe, [failed]);
	}

	onModuleDestroy(): void {
		const { meter, failed } = projectionInstruments();
		meter.removeBatchObservableCallback(this.observe, [failed]);
	}
}
