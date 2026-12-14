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
import { chunks } from '../../../../common/utils/array-chunks.util';
import { isChainUnreachable } from '../../../../common/utils/error/chain-unreachable.util';
import { addSeconds } from '../../../../common/utils/time.util';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import { databaseNow } from '../../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../../infra/redis/providers/redis-lock.provider';
import {
	AUTO_SWEEP,
	AUTO_SWEEP_DEFERRED_REVERTS,
	AUTO_SWEEP_FAILURE_REASONS,
	AUTO_SWEEP_OPERATOR_REVERTS,
} from '../../../constants/auto-sweep.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../../constants/settlement.constants';
import { AutoSweep } from '../../../entities/auto-sweep.entity';
import { EscrowAccount } from '../../../entities/escrow-account.entity';
import { SettlementTransaction } from '../../../entities/settlement-transaction.entity';
import { AutoSweepFailure } from '../../../enums/auto-sweep-failure.enum';
import { SettlementTransactionKind } from '../../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../../enums/settlement-transaction-status.enum';
import {
	type EnabledAutoSweep,
	enabledAutoSweeps,
} from '../../../queries/auto-sweep-state.query';
import { ChainClockService } from '../../../services/escrow/chain-clock.service';
import { RelayFeeQuoteService } from '../../../services/relay/relay-fee-quote.service';
import {
	contractRevertReason,
	isDefinitiveRevert,
} from '../../../utils/chain-error.util';
import { accountBlocked } from '../../../utils/escrow/account-block.util';
import { microUsd } from '../../../utils/escrow/escrow-amount.util';
import {
	configuredDepositRouter,
	configuredEscrow,
} from '../../../utils/escrow/escrow-identity.util';
import { EscrowWriterService } from '../escrow/escrow-writer.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';

const FAILED_TRANSACTION_STATUSES: ReadonlySet<string> = new Set([
	SettlementTransactionStatus.REVERTED,
	SettlementTransactionStatus.DROPPED,
]);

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
		private readonly quotes: RelayFeeQuoteService,
		private readonly writer: EscrowWriterService,
		private readonly transactions: OperatorTransactionService,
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
		const blocked = await this.blockedWallets(manager, due);
		for (const each of due) {
			if (blocked.has(each.walletAddress)) continue;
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

	private async blockedWallets(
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
				.filter((account) => accountBlocked(account, chainNow))
				.map(({ address }) => address)
		);
	}

	private async sweep(due: DueSweep): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const last = await this.lastTransactionStatus(manager, due.operation);
		if (last === SettlementTransactionStatus.PENDING) return;
		if (last !== null && FAILED_TRANSACTION_STATUSES.has(last)) {
			await this.fail(manager, due, now, AutoSweepFailure.TRANSACTION_FAILED);
			return;
		}
		if (this.retryWaiting(due.operation, now)) return;
		const failure = await this.send(due, now);
		if (failure !== null) await this.fail(manager, due, now, failure);
	}

	private retryWaiting(operation: AutoSweep | null, now: Date): boolean {
		if (!operation?.failure || !operation.lastAttemptAt) return false;
		return now < addSeconds(operation.lastAttemptAt, AUTO_SWEEP.RETRY_SECONDS);
	}

	private async send(
		due: DueSweep,
		now: Date
	): Promise<AutoSweepFailure | null> {
		try {
			return await this.sendPriced(due, now);
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			const reason = contractRevertReason(error);
			if (AUTO_SWEEP_DEFERRED_REVERTS.has(reason)) return null;
			if (AUTO_SWEEP_OPERATOR_REVERTS.has(reason)) throw error;
			return AutoSweepFailure.REVERTED;
		}
	}

	private async sendPriced(
		{ organizationId, walletAddress, terms }: DueSweep,
		now: Date
	): Promise<AutoSweepFailure | null> {
		const maximumFee = microUsd(terms.maxRelayFeeMicroUsd);
		const priced = await this.writer.sweep(walletAddress, maximumFee);
		const relayFee = this.quotes.cost(
			priced.gas,
			await this.quotes.transactionPricing({
				account: this.config.get('settlement.relayerAddress'),
				...priced,
			})
		);
		if (relayFee > maximumFee) return AutoSweepFailure.RELAY_FEE_ABOVE_CAP;
		await this.transactions.send(
			SettlementTransactionKind.SWEEP,
			await this.writer.sweep(walletAddress, relayFee),
			{},
			async (manager, hash) => {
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
			}
		);
		return null;
	}

	private async lastTransactionStatus(
		manager: EntityManager,
		operation: AutoSweep | null
	): Promise<SettlementTransactionStatus | null> {
		if (!operation?.lastTransactionHash || operation.failure !== null) {
			return null;
		}
		const transaction = await manager.findOne(
			SettlementTransaction,
			{ transactionHash: operation.lastTransactionHash },
			{ fields: ['status'] }
		);
		return transaction?.status ?? null;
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
