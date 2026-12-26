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
import { Inject, Injectable, Logger } from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import {
	decodeFunctionData,
	type Hash,
	isAddressEqual,
	type PublicClient,
	parseEventLogs,
	parseTransaction,
	type TransactionReceipt,
} from 'viem';
import { minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { EARNINGS_POSTING } from '../../constants/earnings.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { EarningsReduction } from '../../entities/earnings/earnings-reduction.entity';
import type { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import {
	type EarningsChainReference,
	indexedEarningsTransaction,
	payoutsIndexedThrough,
} from '../../queries/earnings/indexed-earnings-events.query';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { EarningsAllocationService } from './earnings-allocation.service';
import { EarningsReductionSettlementService } from './earnings-reduction-settlement.service';

const NOTHING_TAKEN = 0n;

export type ReferencedOutcome =
	| { indexed: false }
	| { indexed: true; transactionHash: Hash | null };

const NOT_REFERENCED: ReferencedOutcome = {
	indexed: true,
	transactionHash: null,
};

@Injectable()
export class EarningsOutcomeService {
	private readonly logger = new Logger(EarningsOutcomeService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly allocations: EarningsAllocationService,
		private readonly reductions: EarningsReductionSettlementService
	) {}

	async minedByReference(
		transaction: Pick<
			SettlementTransaction,
			'signedTransaction' | 'relayerAddress' | 'nonce'
		>,
		confirmedBlock: bigint
	): Promise<ReferencedOutcome> {
		const reference = this.reference(transaction);
		if (!reference) return NOT_REFERENCED;
		const manager = this.entityManager.fork();
		const payouts = configuredPayouts(this.config);
		const indexedThrough = await payoutsIndexedThrough(manager, payouts);
		if (indexedThrough === null) return { indexed: false };
		const through = minBigInt(confirmedBlock, indexedThrough);
		if (
			through < confirmedBlock &&
			!(await this.nonceUsedBy(transaction, through))
		) {
			return { indexed: false };
		}
		return {
			indexed: true,
			transactionHash: await indexedEarningsTransaction(
				manager,
				payouts,
				reference,
				through
			),
		};
	}

	private async nonceUsedBy(
		{
			relayerAddress,
			nonce,
		}: Pick<SettlementTransaction, 'relayerAddress' | 'nonce'>,
		blockNumber: bigint
	): Promise<boolean> {
		const mined = await this.client.getTransactionCount({
			address: relayerAddress,
			blockNumber,
		});
		return mined > nonce;
	}

	private reference({
		signedTransaction,
	}: Pick<
		SettlementTransaction,
		'signedTransaction'
	>): EarningsChainReference | null {
		const { to, data } = parseTransaction(signedTransaction);
		if (
			!to ||
			!data ||
			!isAddressEqual(to, configuredPayouts(this.config).contractAddress)
		) {
			return null;
		}
		const call = decodeFunctionData({ abi: snapflowSupplierPayoutsAbi, data });
		switch (call.functionName) {
			case 'postEarnings':
				return { collectionRef: call.args[1] };
			case 'reduceLocked':
				return { ref: call.args[3], hostAddress: call.args[0] };
			default:
				return null;
		}
	}

	async settle(
		manager: EntityManager,
		transaction: SettlementTransaction,
		receipt: TransactionReceipt | null
	): Promise<void> {
		switch (transaction.kind) {
			case SettlementTransactionKind.EARNINGS_POSTING:
				return this.postingSettled(manager, transaction, receipt);
			case SettlementTransactionKind.EARNINGS_REDUCTION:
				return this.reductionSettled(manager, transaction, receipt);
			default:
				return;
		}
	}

	private async postingSettled(
		manager: EntityManager,
		transaction: SettlementTransaction,
		receipt: TransactionReceipt | null
	): Promise<void> {
		const posting = await manager.findOne(
			EarningsPosting,
			{ transactionId: transaction.id },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!posting || posting.status !== EarningsPostingStatus.SENT) return;
		if (transaction.status === SettlementTransactionStatus.DROPPED) {
			posting.status = EarningsPostingStatus.FAILED;
			await this.locks.releaseClaim(EARNINGS_POSTING.CLAIM_KEY);
			this.logger.warn(
				`Earnings posting ${posting.id} was dropped: its nonce was used and the indexed chain holds no posting with its collection reference; its charges are planned again on the next run`
			);
			return;
		}
		if (
			transaction.status !== SettlementTransactionStatus.SUCCEEDED ||
			!receipt
		) {
			posting.status = EarningsPostingStatus.FAILED;
			this.logger.error(
				`Earnings posting ${posting.id} reverted in ${transaction.transactionHash}; its charges are planned again`
			);
			return;
		}
		await this.allocations.confirm(
			manager,
			posting,
			receipt,
			configuredPayouts(this.config).contractAddress,
			await databaseNow(manager)
		);
		const { timestamp } = await this.client.getBlock({
			blockNumber: receipt.blockNumber,
		});
		manager.assign(posting, {
			status: EarningsPostingStatus.CONFIRMED,
			postedAt: chainTimestamp(timestamp),
		});
	}

	private async reductionSettled(
		manager: EntityManager,
		transaction: SettlementTransaction,
		receipt: TransactionReceipt | null
	): Promise<void> {
		const reduction = await manager.findOne(
			EarningsReduction,
			{ transactionId: transaction.id },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!reduction || reduction.settledAt !== null) return;
		switch (transaction.status) {
			case SettlementTransactionStatus.DROPPED:
				reduction.transactionId = null;
				return;
			case SettlementTransactionStatus.REVERTED:
				this.logger.warn(
					`Earnings reduction ${reduction.id} reverted in ${transaction.transactionHash}; nothing was taken on chain`
				);
				return this.reductions.settle(manager, reduction, NOTHING_TAKEN);
			case SettlementTransactionStatus.SUCCEEDED:
				return this.reductions.settle(
					manager,
					reduction,
					this.reducedOnChain(reduction, transaction, receipt)
				);
			default:
				return;
		}
	}

	private reducedOnChain(
		reduction: EarningsReduction,
		transaction: SettlementTransaction,
		receipt: TransactionReceipt | null
	): bigint {
		const payouts = configuredPayouts(this.config).contractAddress;
		const reduced = parseEventLogs({
			abi: snapflowSupplierPayoutsAbi,
			eventName: 'EarningsReduced',
			logs: (receipt?.logs ?? []).filter(({ address }) =>
				isAddressEqual(address, payouts)
			),
		}).find(
			({ args }) =>
				args.ref === reduction.ref &&
				isAddressEqual(args.host, reduction.hostAddress)
		);
		if (!reduced) {
			throw new Error(
				`Earnings reduction ${reduction.id} succeeded in ${transaction.transactionHash} without an EarningsReduced event`
			);
		}
		return reduced.args.amount;
	}
}
