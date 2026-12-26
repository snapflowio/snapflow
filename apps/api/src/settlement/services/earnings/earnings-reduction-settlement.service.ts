/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import type { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import {
	offsetShortfall,
	reductionOffsetSource,
} from '../../utils/earnings/host-offset.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';

@Injectable()
export class EarningsReductionSettlementService {
	private readonly logger = new Logger(EarningsReductionSettlementService.name);

	constructor(private readonly alerts: SettlementAlertService) {}

	async settle(
		manager: EntityManager,
		reduction: EarningsReduction,
		takenMicroUsd: bigint
	): Promise<void> {
		if (reduction.settledAt !== null) return;
		const now = await databaseNow(manager);
		const requested = microUsd(reduction.amountMicroUsd);
		const reduced = minBigInt(takenMicroUsd, requested);
		manager.assign(reduction, {
			reducedMicroUsd: reduced.toString(),
			settledAt: now,
		});
		const shortfall = requested - reduced;
		if (shortfall === 0n) return;
		const offset = offsetShortfall(
			manager,
			reductionOffsetSource(reduction),
			shortfall,
			now
		);
		if (offset) {
			this.logger.warn(
				`Earnings reduction ${reduction.id} took ${reduced} of ${requested} micro-USD from the locked earnings of host ${reduction.hostAddress}; the other ${shortfall} micro-USD are netted from the host's next postings`
			);
			return;
		}
		await this.alerts.record(
			manager,
			SettlementAlertKind.EARNINGS_REDUCTION_SHORT,
			`Earnings reduction ${reduction.id} (${reduction.reason}) took ${reduced} of ${requested} micro-USD from host ${reduction.hostAddress}: the other ${shortfall} micro-USD had already unlocked and are not netted from later postings.`,
			reduction.id
		);
	}
}
