/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import {
	type Hex,
	isAddressEqual,
	parseEventLogs,
	type TransactionReceipt,
} from 'viem';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { CollectionRun } from '../../entities/collection/collection-run.entity';
import type { SettlementTransaction } from '../../entities/settlement-transaction.entity';
import { CollectionRunStatus } from '../../enums/collection/collection-run-status.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import { claimFailureOf } from '../../utils/escrow/claim-failure.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { ChargeCoverageService } from './charge-coverage.service';

@Injectable()
export class CollectionOutcomeService {
	private readonly logger = new Logger(CollectionOutcomeService.name);

	constructor(
		private readonly coverage: ChargeCoverageService,
		private readonly alerts: SettlementAlertService
	) {}

	async settle(
		manager: EntityManager,
		transaction: SettlementTransaction,
		receipt: TransactionReceipt | null
	): Promise<void> {
		if (transaction.kind !== SettlementTransactionKind.COLLECTION_CLAIM) return;
		const [found] = await manager.execute<{ id: string }[]>(
			`SELECT id FROM collection_run WHERE "transactionIds" @> ?::jsonb`,
			[JSON.stringify([transaction.id])]
		);
		if (!found) return;
		const run = await manager.findOneOrFail(
			CollectionRun,
			{ id: found.id },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (run.status !== CollectionRunStatus.RUNNING) return;
		const now = await databaseNow(manager);
		run.finishedAt = now;
		if (
			transaction.status !== SettlementTransactionStatus.SUCCEEDED ||
			!receipt
		) {
			run.status = CollectionRunStatus.FAILED;
			return;
		}
		const logs = parseEventLogs({
			abi: snapflowEscrowAbi,
			eventName: ['Claimed', 'ClaimResult'],
			logs: receipt.logs.filter(({ address }) =>
				isAddressEqual(address, transaction.contractAddress)
			),
		});
		let claimed = 0n;
		for (const log of logs) {
			if (log.eventName === 'ClaimResult') {
				await this.failed(manager, transaction, log.args);
				continue;
			}
			const { channelId, amount, cumulativeAmount } = log.args;
			await this.collect(
				manager,
				transaction,
				channelId,
				cumulativeAmount,
				now
			);
			claimed += amount;
		}
		run.claimedMicroUsd = claimed.toString();
		run.status = CollectionRunStatus.CLAIMED;
	}

	private channel(
		manager: EntityManager,
		transaction: SettlementTransaction,
		channelId: Hex
	): Promise<PaymentChannel | null> {
		return manager.findOne(
			PaymentChannel,
			{
				chainId: transaction.chainId,
				contractAddress: transaction.contractAddress,
				channelId,
			},
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
	}

	private async failed(
		manager: EntityManager,
		transaction: SettlementTransaction,
		result: { channelId: Hex; reason: Hex }
	): Promise<void> {
		const failure = claimFailureOf(result.reason);
		if (failure === null) return;
		const channel = await this.channel(manager, transaction, result.channelId);
		if (!channel) return;
		channel.claimError = failure;
		await this.alerts.raise(
			SettlementAlertKind.COLLECTION_FAILED,
			`The escrow refused the claim on payment channel ${channel.id} of organization ${channel.customerOrganizationId} in ${transaction.transactionHash}: ${failure}. The channel is claimed again with the hourly collection, not on every run.`,
			channel.id
		);
	}

	private async collect(
		manager: EntityManager,
		transaction: SettlementTransaction,
		channelId: Hex,
		cumulativeAmount: bigint,
		now: Date
	): Promise<void> {
		const channel = await this.channel(manager, transaction, channelId);
		if (!channel) {
			this.logger.error(
				`Claim ${transaction.transactionHash} collected channel ${channelId}, which is not recorded`
			);
			return;
		}
		manager.assign(channel, {
			claimedMicroUsd: maxBigInt(
				microUsd(channel.claimedMicroUsd),
				cumulativeAmount
			).toString(),
			lastClaimedAt: now,
			claimError: null,
		});
		const unallocatedMicroUsd = await this.coverage.collect(manager, channel);
		if (unallocatedMicroUsd > 0n) {
			this.logger.log(
				`Channel ${channel.id} holds ${unallocatedMicroUsd} micro-USD of claims and credits beyond its charges after claim ${transaction.transactionHash}; they pay its next charges`
			);
		}
	}
}
