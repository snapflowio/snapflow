/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { type Address, erc20Abi, type PublicClient } from 'viem';
import { FundingNoticeKind } from '../../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../../billing/events/funding-notice.event';
import { isChainUnreachable } from '../../../../common/utils/error/chain-unreachable.util';
import { addSeconds } from '../../../../common/utils/time.util';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import { databaseNow } from '../../../../infra/database/utils/database-time.util';
import { enqueueFundingNotice } from '../../../../notification/utils/notice-outbox.util';
import {
	AUTO_TOP_UP_DEFERRED_REVERTS,
	AUTO_TOP_UP_FAILURE_REASONS,
	AUTO_TOP_UP_OPERATOR_REVERTS,
} from '../../../constants/auto-top-up.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../../constants/settlement.constants';
import { AutoTopUp } from '../../../entities/auto-top-up.entity';
import { EscrowAccount } from '../../../entities/escrow-account.entity';
import { SettlementTransaction } from '../../../entities/settlement-transaction.entity';
import { AutoTopUpFailure } from '../../../enums/auto-top-up-failure.enum';
import { AutoTopUpStatus } from '../../../enums/auto-top-up-status.enum';
import { SettlementTransactionKind } from '../../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../../enums/settlement-transaction-status.enum';
import {
	type ActiveAutoTopUp,
	activeAutoTopUps,
} from '../../../queries/auto-top-up-state.query';
import { ChainClockService } from '../../../services/escrow/chain-clock.service';
import { RelayFeeQuoteService } from '../../../services/relay/relay-fee-quote.service';
import {
	type AutoTopUpLimits,
	autoTopUpDue,
	autoTopUpStatus,
} from '../../../utils/auto-top-up/auto-top-up.util';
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

interface AutoTopUpFailureRecord {
	failure: AutoTopUpFailure;
	attempted: boolean;
}

@Injectable()
export class AutoTopUpKeeperService {
	private readonly logger = new Logger(AutoTopUpKeeperService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly quotes: RelayFeeQuoteService,
		private readonly writer: EscrowWriterService,
		private readonly transactions: OperatorTransactionService,
		private readonly chainClock: ChainClockService
	) {}

	async topUpDue(): Promise<void> {
		const active = await activeAutoTopUps(
			this.entityManager.fork(),
			configuredDepositRouter(this.config)
		);
		for (const each of active) {
			try {
				await this.topUp(each);
			} catch (error) {
				if (isChainUnreachable(error)) throw error;
				this.logger.error(
					`Auto top-up of organization ${each.organizationId} failed`,
					error
				);
			}
		}
	}

	private async topUp(active: ActiveAutoTopUp): Promise<void> {
		const manager = this.entityManager.fork();
		const { walletAddress, limits, operation } = active;
		const now = await databaseNow(manager);
		if (await this.lastTransactionFailed(manager, operation)) {
			return this.fail(manager, active, now, {
				failure: AutoTopUpFailure.TRANSACTION_FAILED,
				attempted: true,
			});
		}
		const account = await manager.findOne(EscrowAccount, {
			...configuredEscrow(this.config),
			address: walletAddress,
		});
		const chainNow = await this.chainClock.now();
		if (accountBlocked(account, chainNow)) return;
		if (!this.due(operation, limits, account, { now, chainNow })) return;
		const shortfall = await this.fundingShortfall(walletAddress, limits);
		if (shortfall !== null) {
			return this.fail(manager, active, now, {
				failure: shortfall,
				attempted: false,
			});
		}
		const failure = await this.send(active, now);
		if (failure !== null) {
			return this.fail(manager, active, now, { failure, attempted: true });
		}
	}

	private due(
		operation: AutoTopUp | null,
		limits: AutoTopUpLimits,
		account: EscrowAccount | null,
		clocks: { now: Date; chainNow: Date }
	): boolean {
		if (!autoTopUpDue(limits, account, clocks.chainNow)) return false;
		const lastAttemptAt = operation?.lastAttemptAt ?? null;
		return (
			lastAttemptAt === null ||
			clocks.now >= addSeconds(lastAttemptAt, limits.minIntervalSeconds)
		);
	}

	private async fundingShortfall(
		walletAddress: Address,
		limits: AutoTopUpLimits
	): Promise<AutoTopUpFailure | null> {
		const usdc = {
			address: this.config.get('settlement.usdcAddress'),
			abi: erc20Abi,
		} as const;
		const [allowance, balance] = await Promise.all([
			this.client.readContract({
				...usdc,
				functionName: 'allowance',
				args: [
					walletAddress,
					this.config.get('settlement.depositRouterAddress'),
				],
			}),
			this.client.readContract({
				...usdc,
				functionName: 'balanceOf',
				args: [walletAddress],
			}),
		]);
		const amount = microUsd(limits.amountMicroUsd);
		if (balance < amount) return AutoTopUpFailure.BALANCE_TOO_LOW;
		return allowance < amount ? AutoTopUpFailure.ALLOWANCE_TOO_LOW : null;
	}

	private async send(
		active: ActiveAutoTopUp,
		now: Date
	): Promise<AutoTopUpFailure | null> {
		try {
			return await this.sendPriced(active, now);
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			const reason = contractRevertReason(error);
			if (AUTO_TOP_UP_DEFERRED_REVERTS.has(reason)) return null;
			if (AUTO_TOP_UP_OPERATOR_REVERTS.has(reason)) throw error;
			return AutoTopUpFailure.REVERTED;
		}
	}

	private async sendPriced(
		{ organizationId, walletAddress, limits }: ActiveAutoTopUp,
		now: Date
	): Promise<AutoTopUpFailure | null> {
		const maximumFee = microUsd(limits.maxRelayFeeMicroUsd);
		const priced = await this.writer.autoTopUp(walletAddress, maximumFee);
		const relayFee = this.quotes.cost(
			priced.gas,
			await this.quotes.transactionPricing({
				account: this.config.get('settlement.relayerAddress'),
				...priced,
			})
		);
		if (relayFee > maximumFee) return AutoTopUpFailure.RELAY_FEE_ABOVE_CAP;
		await this.transactions.send(
			SettlementTransactionKind.AUTO_TOP_UP,
			await this.writer.autoTopUp(walletAddress, relayFee),
			{},
			async (manager, hash) => {
				await manager.upsert(
					AutoTopUp,
					{
						organizationId,
						lastAttemptAt: now,
						lastTransactionHash: hash,
						lastFailedAt: null,
						failure: null,
						updatedAt: now,
					},
					{
						onConflictFields: ['organizationId'],
						onConflictMergeFields: [
							'lastAttemptAt',
							'lastTransactionHash',
							'lastFailedAt',
							'failure',
							'updatedAt',
						],
					}
				);
			}
		);
		return null;
	}

	private async lastTransactionFailed(
		manager: EntityManager,
		operation: AutoTopUp | null
	): Promise<boolean> {
		if (!operation?.lastTransactionHash || operation.failure !== null) {
			return false;
		}
		const transaction = await manager.findOne(
			SettlementTransaction,
			{ transactionHash: operation.lastTransactionHash },
			{ fields: ['status'] }
		);
		return (
			transaction !== null &&
			FAILED_TRANSACTION_STATUSES.has(transaction.status)
		);
	}

	private async fail(
		manager: EntityManager,
		{ organizationId, limits, operation }: ActiveAutoTopUp,
		now: Date,
		{ failure, attempted }: AutoTopUpFailureRecord
	): Promise<void> {
		const failing =
			autoTopUpStatus(operation, limits) === AutoTopUpStatus.FAILING;
		if (failing && operation?.failure === failure && !attempted) return;
		await manager.transactional(async (transaction) => {
			await transaction.upsert(
				AutoTopUp,
				{
					organizationId,
					...(attempted ? { lastAttemptAt: now } : {}),
					lastFailedAt: now,
					failure,
					updatedAt: now,
				},
				{
					onConflictFields: ['organizationId'],
					onConflictMergeFields: [
						...(attempted ? (['lastAttemptAt'] as const) : []),
						'lastFailedAt',
						'failure',
						'updatedAt',
					],
				}
			);
			if (failing) return;
			await enqueueFundingNotice(
				transaction,
				new FundingNoticeEvent(
					organizationId,
					`auto-top-up:${organizationId}:${now.getTime()}`,
					{
						kind: FundingNoticeKind.AUTO_TOP_UP_FAILED,
						amountMicroUsd: limits.amountMicroUsd,
						reason: AUTO_TOP_UP_FAILURE_REASONS[failure],
					},
					now
				)
			);
		});
		this.logger.warn(
			`Auto top-up of organization ${organizationId} failed: ${AUTO_TOP_UP_FAILURE_REASONS[failure]}`
		);
	}
}
