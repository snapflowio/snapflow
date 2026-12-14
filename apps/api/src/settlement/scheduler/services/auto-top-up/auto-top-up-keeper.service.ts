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
import { sanctionedAmong } from '../../../queries/sanctions-screening.query';
import { ChainClockService } from '../../../services/escrow/chain-clock.service';
import { RelayFeeQuoteService } from '../../../services/relay/relay-fee-quote.service';
import {
	type AutoTopUpLimits,
	autoTopUpDue,
	autoTopUpInFlight,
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

interface Clocks {
	now: Date;
	chainNow: Date;
}

const TopUpOutcome = {
	SENT: 'sent',
	IDLE: 'idle',
	FAILED: 'failed',
} as const;

type TopUpOutcome = (typeof TopUpOutcome)[keyof typeof TopUpOutcome];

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
		const byCustomer = new Map<Address, ActiveAutoTopUp[]>();
		for (const each of active) {
			byCustomer.set(each.walletAddress, [
				...(byCustomer.get(each.walletAddress) ?? []),
				each,
			]);
		}
		for (const payers of byCustomer.values()) {
			try {
				await this.topUpCustomer(payers);
			} catch (error) {
				if (isChainUnreachable(error)) throw error;
				this.logger.error(
					`Auto top-up of organization ${payers[0]?.organizationId} failed`,
					error
				);
			}
		}
	}

	private async topUpCustomer(payers: ActiveAutoTopUp[]): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const chainNow = await this.chainClock.now();
		const clocks = { now, chainNow };
		const pending: ActiveAutoTopUp[] = [];
		for (const each of payers) {
			if (await this.lastTransactionFailed(manager, each.operation)) {
				await this.fail(manager, each, now, {
					failure: AutoTopUpFailure.TRANSACTION_FAILED,
					attempted: true,
				});
				continue;
			}
			if (autoTopUpInFlight(each.operation, each.limits, now)) return;
			pending.push(each);
		}
		if (pending.length === 0) return;
		const account = await manager.findOne(EscrowAccount, {
			...configuredEscrow(this.config),
			address: pending[0].walletAddress,
		});
		if (accountBlocked(account, chainNow)) return;
		for (const each of pending) {
			const outcome = await this.topUp(manager, each, account, clocks);
			if (outcome === TopUpOutcome.SENT) return;
		}
	}

	private async topUp(
		manager: EntityManager,
		active: ActiveAutoTopUp,
		account: EscrowAccount | null,
		{ now, chainNow }: Clocks
	): Promise<TopUpOutcome> {
		const { lastAttemptAt } = active.operation;
		if (
			!autoTopUpDue(active.limits, account, chainNow) ||
			(lastAttemptAt !== null &&
				now < addSeconds(lastAttemptAt, active.limits.minIntervalSeconds))
		) {
			return TopUpOutcome.IDLE;
		}
		if ((await sanctionedAmong(manager, [active.payerAddress])).size > 0) {
			await this.fail(manager, active, now, {
				failure: AutoTopUpFailure.PAYER_SANCTIONED,
				attempted: false,
			});
			return TopUpOutcome.FAILED;
		}
		const shortfall = await this.fundingShortfall(
			active.payerAddress,
			active.limits
		);
		if (shortfall !== null) {
			await this.fail(manager, active, now, {
				failure: shortfall,
				attempted: false,
			});
			return TopUpOutcome.FAILED;
		}
		const sent = await this.send(active, now);
		if (sent === TopUpOutcome.IDLE || sent === TopUpOutcome.SENT) return sent;
		await this.fail(manager, active, now, { failure: sent, attempted: true });
		return TopUpOutcome.FAILED;
	}

	private async fundingShortfall(
		payerAddress: Address,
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
					payerAddress,
					this.config.get('settlement.depositRouterAddress'),
				],
			}),
			this.client.readContract({
				...usdc,
				functionName: 'balanceOf',
				args: [payerAddress],
			}),
		]);
		const amount = microUsd(limits.amountMicroUsd);
		if (balance < amount) return AutoTopUpFailure.BALANCE_TOO_LOW;
		return allowance < amount ? AutoTopUpFailure.ALLOWANCE_TOO_LOW : null;
	}

	private async send(
		active: ActiveAutoTopUp,
		now: Date
	): Promise<
		AutoTopUpFailure | typeof TopUpOutcome.SENT | typeof TopUpOutcome.IDLE
	> {
		try {
			return await this.sendPriced(active, now);
		} catch (error) {
			if (!isDefinitiveRevert(error)) throw error;
			const reason = contractRevertReason(error);
			if (AUTO_TOP_UP_DEFERRED_REVERTS.has(reason)) return TopUpOutcome.IDLE;
			if (AUTO_TOP_UP_OPERATOR_REVERTS.has(reason)) throw error;
			return AutoTopUpFailure.REVERTED;
		}
	}

	private async sendPriced(
		{ organizationId, payerAddress, walletAddress, limits }: ActiveAutoTopUp,
		now: Date
	): Promise<
		typeof AutoTopUpFailure.RELAY_FEE_ABOVE_CAP | typeof TopUpOutcome.SENT
	> {
		const maximumFee = microUsd(limits.maxRelayFeeMicroUsd);
		const priced = await this.writer.autoTopUp(
			payerAddress,
			walletAddress,
			maximumFee
		);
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
			await this.writer.autoTopUp(payerAddress, walletAddress, relayFee),
			{},
			async (manager, hash) => {
				await manager.nativeUpdate(
					AutoTopUp,
					{ organizationId, payerAddress },
					{
						lastAttemptAt: now,
						lastTransactionHash: hash,
						lastFailedAt: null,
						failure: null,
						updatedAt: now,
					}
				);
			}
		);
		return TopUpOutcome.SENT;
	}

	private async lastTransactionFailed(
		manager: EntityManager,
		operation: AutoTopUp
	): Promise<boolean> {
		if (!operation.lastTransactionHash || operation.failure !== null) {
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
		{ organizationId, payerAddress, limits, operation }: ActiveAutoTopUp,
		now: Date,
		{ failure, attempted }: AutoTopUpFailureRecord
	): Promise<void> {
		const failing =
			autoTopUpStatus(operation, limits) === AutoTopUpStatus.FAILING;
		if (failing && operation.failure === failure && !attempted) return;
		await manager.transactional(async (transaction) => {
			await transaction.nativeUpdate(
				AutoTopUp,
				{ organizationId, payerAddress },
				{
					...(attempted ? { lastAttemptAt: now } : {}),
					lastFailedAt: now,
					failure,
					updatedAt: now,
				}
			);
			if (failing) return;
			await enqueueFundingNotice(
				transaction,
				new FundingNoticeEvent(
					organizationId,
					`auto-top-up:${organizationId}:${payerAddress}:${now.getTime()}`,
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
			`Auto top-up of organization ${organizationId} from ${payerAddress} failed: ${AUTO_TOP_UP_FAILURE_REASONS[failure]}`
		);
	}
}
