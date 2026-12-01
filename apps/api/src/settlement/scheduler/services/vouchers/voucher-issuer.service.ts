/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { LogExecution } from '../../../../common/decorators/log-execution.decorator';
import { addSeconds } from '../../../../common/utils/time.util';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import { databaseNow } from '../../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../../infra/redis/providers/redis-lock.provider';
import { SettingsService } from '../../../../settings/services/settings.service';
import { VOUCHER_ISSUER } from '../../../constants/payment-channel.constants';
import { PaymentChannel } from '../../../entities/payment-channel.entity';
import { ChainClockService } from '../../../services/escrow/chain-clock.service';
import {
	VoucherIssuanceService,
	type VoucherSettings,
} from '../../../services/vouchers/voucher-issuance.service';
import { configuredEscrow } from '../../../utils/escrow/escrow-identity.util';

@Injectable()
export class VoucherIssuerService {
	private readonly logger = new Logger(VoucherIssuerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly locks: RedisLockProvider,
		private readonly issuance: VoucherIssuanceService,
		private readonly chainClock: ChainClockService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@LogExecution(VOUCHER_ISSUER.JOB)
	@CreateRequestContext()
	async issueDueVouchers(): Promise<void> {
		await this.locks.runExclusive(
			VOUCHER_ISSUER.JOB,
			VOUCHER_ISSUER.LOCK_TTL_SECONDS,
			async () => {
				const settings = await this.settings.get();
				const manager = this.entityManager.fork();
				const due = await manager.find(
					PaymentChannel,
					{
						...configuredEscrow(this.config),
						nextIssueAt: { $lte: await databaseNow(manager) },
					},
					{
						fields: ['id'],
						orderBy: { nextIssueAt: QueryOrder.ASC },
						limit: VOUCHER_ISSUER.BATCH_SIZE,
					}
				);
				for (const { id } of due) await this.evaluate(id, settings);
			}
		);
	}

	private async evaluate(
		paymentChannelId: string,
		settings: VoucherSettings
	): Promise<void> {
		try {
			const chainClock = {
				now: await this.chainClock.now(),
				reachedSeconds: await this.chainClock.reachedSeconds(),
			};
			await this.entityManager
				.fork()
				.transactional((manager) =>
					this.issuance.evaluate(
						manager,
						paymentChannelId,
						settings,
						chainClock
					)
				);
		} catch (error) {
			this.logger.error(
				`Issuing vouchers for payment channel ${paymentChannelId} failed; retrying in ${settings.voucherIntervalSeconds}s`,
				error
			);
			const manager = this.entityManager.fork();
			await manager.nativeUpdate(
				PaymentChannel,
				{ id: paymentChannelId },
				{
					nextIssueAt: addSeconds(
						await databaseNow(manager),
						settings.voucherIntervalSeconds
					),
				}
			);
		}
	}
}
