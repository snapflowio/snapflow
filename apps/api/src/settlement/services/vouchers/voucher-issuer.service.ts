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
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { forEachConcurrently } from '../../../common/utils/concurrency/for-each-concurrently.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	VOUCHER_CADENCE,
	VOUCHER_ISSUER,
} from '../../constants/payment-channel.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { VoucherIssuanceService } from './voucher-issuance.service';

@Injectable()
export class VoucherIssuerService {
	private readonly logger = new Logger(VoucherIssuerService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly issuance: VoucherIssuanceService,
		private readonly chainClock: ChainClockService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async issueDueVouchers(): Promise<void> {
		await this.locks.runExclusive(
			VOUCHER_ISSUER.JOB,
			VOUCHER_ISSUER.LOCK_TTL_SECONDS,
			async () => {
				const signal = scopedAbortSignal();
				let drained = false;
				while (!drained && !signal?.aborted) {
					const due = await this.stalestDue();
					await forEachConcurrently(due, VOUCHER_ISSUER.CONCURRENCY, (id) =>
						this.evaluate(id)
					);
					drained = due.length < VOUCHER_ISSUER.BATCH_SIZE;
				}
			}
		);
	}

	private async stalestDue(): Promise<string[]> {
		const manager = this.entityManager.fork();
		const due = await manager.find(
			PaymentChannel,
			{
				...configuredEscrow(this.config),
				nextIssueAt: { $lte: await databaseNow(manager) },
			},
			{
				fields: ['id'],
				orderBy: { nextIssueAt: QueryOrder.ASC, id: QueryOrder.ASC },
				limit: VOUCHER_ISSUER.BATCH_SIZE,
			}
		);
		return due.map(({ id }) => id);
	}

	private async evaluate(paymentChannelId: string): Promise<void> {
		try {
			const chainClock = {
				now: await this.chainClock.now(),
				reachedSeconds: await this.chainClock.reachedSeconds(),
			};
			await this.entityManager
				.fork()
				.transactional((manager) =>
					this.issuance.evaluate(manager, paymentChannelId, chainClock)
				);
		} catch (error) {
			this.logger.error(
				`Issuing vouchers for payment channel ${paymentChannelId} failed; retrying in ${VOUCHER_CADENCE.INTERVAL_SECONDS}s`,
				error
			);
			const manager = this.entityManager.fork();
			await manager.nativeUpdate(
				PaymentChannel,
				{ id: paymentChannelId },
				{
					nextIssueAt: addSeconds(
						await databaseNow(manager),
						VOUCHER_CADENCE.INTERVAL_SECONDS
					),
				}
			);
		}
	}
}
