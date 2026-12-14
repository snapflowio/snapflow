/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettlementErrorCode } from '../../constants/payment-channel.constants';
import {
	type SanctionsHoldDto,
	toSanctionsHoldDto,
} from '../../dto/sanctions-hold.dto';
import { SanctionsHold } from '../../entities/sanctions-hold.entity';
import { activeSanctionsHolds } from '../../queries/sanctions-hold.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class SanctionsHoldService {
	private readonly logger = new Logger(SanctionsHoldService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async active(): Promise<SanctionsHoldDto[]> {
		const holds = await activeSanctionsHolds(
			this.entityManager.fork(),
			configuredEscrow(this.config)
		);
		return holds.map(toSanctionsHoldDto);
	}

	async release(holdId: string, userId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const hold = await manager.findOne(
				SanctionsHold,
				{ id: holdId, ...configuredEscrow(this.config), releasedAt: null },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!hold) {
				throw new NotFoundException({
					code: SettlementErrorCode.SANCTIONS_HOLD_NOT_FOUND,
					message: 'No active sanctions hold has this ID',
				});
			}
			hold.releasedAt = await databaseNow(manager);
			hold.releasedByUserId = userId;
			this.logger.log(
				`Released the ${hold.amountMicroUsd} micro-USD sanctions hold ${hold.id} of organization ${hold.organizationId}`
			);
		});
	}
}
