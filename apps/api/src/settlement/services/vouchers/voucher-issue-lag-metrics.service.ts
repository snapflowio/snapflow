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
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import { voucherIssueLagSeconds } from '../../queries/vouchers/voucher-issue-lag.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';

const voucherIssueLag = lazyInstrument((meter) =>
	meter.createObservableGauge(METRIC_NAME.SETTLEMENT_VOUCHER_ISSUE_LAG, {
		description:
			'How long the payment channel that waits longest for its voucher evaluation has been due. Machines pause the workloads of a channel that stays due for a whole voucher interval',
		unit: METRIC_UNIT.SECONDS,
	})
);

@Injectable()
export class VoucherIssueLagMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	private readonly observe: ObservableCallback = async (result) => {
		result.observe(
			await voucherIssueLagSeconds(
				this.entityManager.fork(),
				configuredEscrow(this.config)
			)
		);
	};

	onApplicationBootstrap(): void {
		voucherIssueLag().addCallback(this.observe);
	}

	onModuleDestroy(): void {
		voucherIssueLag().removeCallback(this.observe);
	}
}
