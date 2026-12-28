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
import type { ObservableCallback } from '@opentelemetry/api';
import {
	METRIC_ATTRIBUTE,
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import { stuckUsageReconciliations } from '../../queries/stuck-usage-reconciliation.query';

const stuckGauge = lazyInstrument((meter) =>
	meter.createObservableGauge(METRIC_NAME.USAGE_RECONCILIATION_STUCK, {
		description:
			'Usage lines whose reconciliation keeps failing and that are still pending, by source',
		unit: METRIC_UNIT.USAGE_LINES,
	})
);

@Injectable()
export class UsageReconciliationMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	constructor(private readonly entityManager: EntityManager) {}

	private readonly observe: ObservableCallback = async (result) => {
		const stuck = await stuckUsageReconciliations(this.entityManager.fork());
		for (const [source, lines] of Object.entries(stuck)) {
			result.observe(lines, { [METRIC_ATTRIBUTE.USAGE_SOURCE]: source });
		}
	};

	onApplicationBootstrap(): void {
		stuckGauge().addCallback(this.observe);
	}

	onModuleDestroy(): void {
		stuckGauge().removeCallback(this.observe);
	}
}
