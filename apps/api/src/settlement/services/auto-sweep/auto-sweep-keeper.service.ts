/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { snapflowDepositRouterAbi } from '@snapflow/contracts/escrow';
import type { PublicClient } from 'viem';
import { chunks } from '../../../common/utils/array-chunks.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import {
	AUTO_SWEEP,
	AUTO_SWEEP_DEFERRED_REVERTS,
	AUTO_SWEEP_FAILURE_REASONS,
} from '../../constants/auto-sweep.constants';
import { FAILED_TRANSACTION_STATUSES } from '../../constants/router-operation.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { AutoSweep } from '../../entities/auto-sweep/auto-sweep.entity';
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { AutoSweepFailure } from '../../enums/auto-sweep/auto-sweep-failure.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import {
	type EnabledAutoSweep,
	enabledAutoSweeps,
} from '../../queries/auto-sweep/auto-sweep-state.query';
import { depositsRefused } from '../../utils/escrow/account-suspension.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import {
	configuredDepositRouter,
	configuredEscrow,
} from '../../utils/escrow/escrow-identity.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { EscrowWriterService } from '../escrow/escrow-writer.service';
import {
	RouterOperationService,
	RouterOutcome,
} from '../operator/router-operation.service';

interface DueSweep extends EnabledAutoSweep {
	sweepable: bigint;
}

@Injectable()
export class AutoSweepKeeperService {
	private readonly logger = new Logger(AutoSweepKeeperService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly writer: EscrowWriterService,
		private readonly operations: RouterOperationService,
		private readonly chainClock: ChainClockService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async sweepDue(): Promise<void> {
		await this.locks.runExclusive(
			AUTO_SWEEP.JOB,
			AUTO_SWEEP.LOCK_TTL_SECONDS,
			() => this.run()
		);
	}

	private async run(): Promise<void> {
		const manager = this.entityManager.fork();
		const enabled = await enabledAutoSweeps(
			manager,
			configuredDepositRouter(this.config)
		);
		if (enabled.length === 0) return;
		const due = await this.dueSweeps(enabled);
		if (due.length === 0) return;
		const refusing = await this.refusingWallets(manager, due);
		for (const each of due) {
			if (refusing.has(each.walletAddress)) continue;
			try {
				await this.sweep(each);
			} catch (error) {
				if (isChainUnreachable(error)) throw error;
				this.logger.error(
					`Auto sweep of organization ${each.organizationId} failed`,
					error
				);
			}
		}
	}

	private async dueSweeps(
		enabled: readonly EnabledAutoSweep[]
	): Promise<DueSweep[]> {
		const router = {
			address: this.config.get('settlement.depositRouterAddress'),
			abi: snapflowDepositRouterAbi,
		} as const;
		const due: DueSweep[] = [];
		for (const batch of chunks(enabled, AUTO_SWEEP.CUSTOMERS_PER_MULTICALL)) {
			const sweepable = await this.client.multicall({
				allowFailure: false,
				deployless: this.client.chain?.contracts?.multicall3 === undefined,
				contracts: batch.map(
					({ walletAddress }) =>
						({
							...router,
							functionName: 'sweepableOf',
							args: [walletAddress],
						}) as const
				),
			});
			batch.forEach((each, index) => {
				const amount = sweepable[index];
				if (amount >= microUsd(each.terms.minAmountMicroUsd)) {
					due.push({ ...each, sweepable: amount });
				}
			});
		}
		return due;
	}

	private async refusingWallets(
		manager: EntityManager,
		due: readonly DueSweep[]
	): Promise<Set<string>> {
		const [accounts, chainNow] = await Promise.all([
			manager.find(EscrowAccount, {
				...configuredEscrow(this.config),
				address: { $in: due.map(({ walletAddress }) => walletAddress) },
			}),
			this.chainClock.now(),
		]);
		return new Set(
			accounts
				.filter((account) => depositsRefused(account, chainNow))
				.map(({ address }) => address)
		);
	}

	private async sweep(due: DueSweep): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const last = await this.operations.lastTransactionStatus(
			manager,
			due.operation
		);
		if (last === SettlementTransactionStatus.PENDING) return;
		if (last !== null && FAILED_TRANSACTION_STATUSES.has(last)) {
			await this.fail(manager, due, now, AutoSweepFailure.TRANSACTION_FAILED);
			return;
		}
		if (
			this.operations.retryWaiting(due.operation, due.terms.termsSetAt, now)
		) {
			return;
		}
		const failure = await this.send(due, now);
		if (failure !== null) await this.fail(manager, due, now, failure);
	}

	private async send(
		{ organizationId, walletAddress, terms }: DueSweep,
		now: Date
	): Promise<AutoSweepFailure | null> {
		const { outcome } = await this.operations.send({
			kind: SettlementTransactionKind.SWEEP,
			maximumRelayFee: microUsd(terms.maxRelayFeeMicroUsd),
			deferredReverts: AUTO_SWEEP_DEFERRED_REVERTS,
			call: (relayFee) => this.writer.sweep(walletAddress, relayFee),
			markSent: async (manager, hash) => {
				await manager.upsert(
					AutoSweep,
					{
						organizationId,
						lastAttemptAt: now,
						lastTransactionHash: hash,
						failure: null,
						updatedAt: now,
					},
					{
						onConflictFields: ['organizationId'],
						onConflictMergeFields: [
							'lastAttemptAt',
							'lastTransactionHash',
							'failure',
							'updatedAt',
						],
					}
				);
			},
		});
		switch (outcome) {
			case RouterOutcome.SENT:
			case RouterOutcome.DEFERRED:
				return null;
			case RouterOutcome.FEE_ABOVE_CAP:
				return AutoSweepFailure.RELAY_FEE_ABOVE_CAP;
			case RouterOutcome.REVERTED:
				return AutoSweepFailure.REVERTED;
		}
	}

	private async fail(
		manager: EntityManager,
		{ organizationId }: DueSweep,
		now: Date,
		failure: AutoSweepFailure
	): Promise<void> {
		const attempted = failure !== AutoSweepFailure.TRANSACTION_FAILED;
		await manager.upsert(
			AutoSweep,
			{
				organizationId,
				...(attempted ? { lastAttemptAt: now } : {}),
				failure,
				updatedAt: now,
			},
			{
				onConflictFields: ['organizationId'],
				onConflictMergeFields: [
					...(attempted ? (['lastAttemptAt'] as const) : []),
					'failure',
					'updatedAt',
				],
			}
		);
		this.logger.warn(
			`Auto sweep of organization ${organizationId} failed: ${AUTO_SWEEP_FAILURE_REASONS[failure]}`
		);
	}
}
