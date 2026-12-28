/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { encodeFunctionData } from 'viem';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SAFE_MARGIN_WITHDRAWAL_BATCH } from '../../constants/earnings.constants';
import { SettlementErrorCode } from '../../constants/payment-channel.constants';
import {
	type CollectionRunPageDto,
	type EarningsPostingPageDto,
	type ListCollectionRunsQueryDto,
	type ListEarningsPostingsQueryDto,
	type SettlementMarginDto,
	toCollectionRunDto,
	toEarningsPostingDto,
	type WithdrawSettlementMarginDto,
} from '../../dto/admin/settlement-operations.dto';
import type { SafeTransactionBatch } from '../../dto/safe/safe-transaction-batch.dto';
import { CollectionRun } from '../../entities/collection/collection-run.entity';
import { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import { safeTransactionBatch } from '../../utils/safe/safe-transaction-batch.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { SpendableMarginService } from '../earnings/spendable-margin.service';

@Injectable()
export class SettlementOperationsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly terms: SettlementTermsService,
		private readonly spendableMargin: SpendableMarginService
	) {}

	async margin(): Promise<SettlementMarginDto> {
		const margin = await this.spendableMargin.read(this.entityManager.fork());
		const { treasury } = await this.terms.governed();
		return {
			freeMicroUsd: margin.freeMicroUsd.toString(),
			hostReductionsPendingMicroUsd:
				margin.hostReductionsPendingMicroUsd.toString(),
			owedToHostsMicroUsd: margin.owedToHostsMicroUsd.toString(),
			blockedMicroUsd: margin.blockedMicroUsd.toString(),
			blockedInSafeMicroUsd: margin.blockedInSafeMicroUsd.toString(),
			blockedSafeBalanceMicroUsd:
				margin.blockedSafeBalanceMicroUsd?.toString() ?? null,
			consumptionTaxMicroUsd: margin.consumptionTaxMicroUsd.toString(),
			refundsPendingMicroUsd: margin.refundsPendingMicroUsd.toString(),
			prepaidMicroUsd: margin.prepaidMicroUsd.toString(),
			spendableMicroUsd: margin.spendableMicroUsd.toString(),
			withdrawableMicroUsd: margin.withdrawableMicroUsd.toString(),
			shortfallMicroUsd: margin.shortfallMicroUsd.toString(),
			treasuryAddress: treasury,
		};
	}

	async withdrawMargin(
		input: WithdrawSettlementMarginDto
	): Promise<SafeTransactionBatch> {
		const manager = this.entityManager.fork();
		const { withdrawableMicroUsd } = await this.spendableMargin.read(manager);
		const amountMicroUsd =
			input.amountMicroUsd === undefined
				? withdrawableMicroUsd
				: microUsd(input.amountMicroUsd);
		if (amountMicroUsd === 0n || amountMicroUsd > withdrawableMicroUsd) {
			throw new ConflictException({
				code: SettlementErrorCode.MARGIN_NOT_WITHDRAWABLE,
				message: `Only ${withdrawableMicroUsd} micro-USD can be withdrawn now; the rest of the payouts contract is reserved`,
			});
		}
		const payouts = configuredPayouts(this.config);
		const { treasury } = await this.terms.governed();
		return safeTransactionBatch(
			payouts.chainId,
			treasury,
			SAFE_MARGIN_WITHDRAWAL_BATCH.NAME,
			`Withdraw ${amountMicroUsd} micro-USD of fees to the treasury Safe ${treasury}`,
			[
				{
					to: payouts.contractAddress,
					data: encodeFunctionData({
						abi: snapflowSupplierPayoutsAbi,
						functionName: 'withdrawMargin',
						args: [amountMicroUsd],
					}),
				},
			],
			await databaseNow(manager)
		);
	}

	async collections(
		query: ListCollectionRunsQueryDto
	): Promise<CollectionRunPageDto> {
		const page = await findCursorPage(
			this.entityManager.fork(),
			CollectionRun,
			{
				where: query.statuses ? { status: { $in: query.statuses } } : {},
				orderBy: { startedAt: QueryOrder.DESC, id: QueryOrder.DESC },
				cursor: query.cursor,
				limit: query.limit,
			}
		);
		return {
			items: page.items.map(toCollectionRunDto),
			nextCursor: page.nextCursor,
		};
	}

	async postings(
		query: ListEarningsPostingsQueryDto
	): Promise<EarningsPostingPageDto> {
		const page = await findCursorPage(
			this.entityManager.fork(),
			EarningsPosting,
			{
				where: query.statuses ? { status: { $in: query.statuses } } : {},
				orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
				cursor: query.cursor,
				limit: query.limit,
			}
		);
		return {
			items: page.items.map(toEarningsPostingDto),
			nextCursor: page.nextCursor,
		};
	}
}
