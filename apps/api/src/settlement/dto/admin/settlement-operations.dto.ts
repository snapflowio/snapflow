/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	pageLimit,
	queryArray,
} from '@snapflow/schemas/common/fields/query.field';
import {
	decimalString,
	positiveDecimalString,
} from '@snapflow/schemas/common/fields/string.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../../common/utils/time.util';
import { SETTLEMENT_OPERATIONS_QUERY } from '../../constants/host-payouts.constants';
import type { CollectionRun } from '../../entities/collection/collection-run.entity';
import type { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { collectionRunStatusSchema } from '../../enums/collection/collection-run-status.enum';
import { earningsPostingStatusSchema } from '../../enums/earnings/earnings-posting-status.enum';
import { evmAddress } from '../fields/evm.field';

const collectionRunSchema = contract(
	'AdminCollectionRun',
	z.object({
		id: z.uuid(),
		status: collectionRunStatusSchema,
		claimedMicroUsd: decimalString,
		channelCount: z.int(),
		transactionIds: z.array(z.uuid()),
		startedAt: z.iso.datetime(),
		finishedAt: nullableTimestamp,
	})
);

type CollectionRunDto = z.input<typeof collectionRunSchema>;

export const collectionRunPageSchema = cursorPage(
	'AdminCollectionRunPage',
	collectionRunSchema
);

export type CollectionRunPageDto = z.input<typeof collectionRunPageSchema>;

export function toCollectionRunDto(run: CollectionRun): CollectionRunDto {
	return {
		id: run.id,
		status: run.status,
		claimedMicroUsd: run.claimedMicroUsd,
		channelCount: run.channelCount,
		transactionIds: run.transactionIds,
		startedAt: run.startedAt.toISOString(),
		finishedAt: toIsoStringOrNull(run.finishedAt),
	};
}

const earningsPostingSchema = contract(
	'AdminEarningsPosting',
	z.object({
		id: z.uuid(),
		collectionRef: z.string(),
		collectionRunId: z.uuid().nullable(),
		status: earningsPostingStatusSchema,
		totalMicroUsd: decimalString,
		itemCount: z.int(),
		transactionId: z.uuid().nullable(),
		createdAt: z.iso.datetime(),
		postedAt: nullableTimestamp,
	})
);

type EarningsPostingDto = z.input<typeof earningsPostingSchema>;

export const earningsPostingPageSchema = cursorPage(
	'AdminEarningsPostingPage',
	earningsPostingSchema
);

export type EarningsPostingPageDto = z.input<typeof earningsPostingPageSchema>;

export function toEarningsPostingDto(
	posting: EarningsPosting
): EarningsPostingDto {
	return {
		id: posting.id,
		collectionRef: posting.collectionRef,
		collectionRunId: posting.collectionRunId,
		status: posting.status,
		totalMicroUsd: posting.totalMicroUsd,
		itemCount: posting.itemCount,
		transactionId: posting.transactionId,
		createdAt: posting.createdAt.toISOString(),
		postedAt: toIsoStringOrNull(posting.postedAt),
	};
}

const settlementOperationsQueryShape = {
	...cursorPageQueryShape,
	limit: pageLimit(SETTLEMENT_OPERATIONS_QUERY),
};

export const listCollectionRunsQuerySchema = z.strictObject({
	...settlementOperationsQueryShape,
	statuses: queryArray(collectionRunStatusSchema).meta({
		description: 'Only runs in one of these statuses',
	}),
});

export type ListCollectionRunsQueryDto = z.output<
	typeof listCollectionRunsQuerySchema
>;

export const listEarningsPostingsQuerySchema = z.strictObject({
	...settlementOperationsQueryShape,
	statuses: queryArray(earningsPostingStatusSchema).meta({
		description: 'Only postings in one of these statuses',
	}),
});

export type ListEarningsPostingsQueryDto = z.output<
	typeof listEarningsPostingsQuerySchema
>;

export const settlementMarginSchema = contract(
	'AdminSettlementMargin',
	z.object({
		freeMicroUsd: decimalString.describe(
			'Balance of the payouts contract above the earnings already posted to hosts'
		),
		hostReductionsPendingMicroUsd: decimalString.describe(
			'Locked host earnings that reductions for sanctions cases, refunds and credits will return to the free margin once they are mined, never more than the host still has locked'
		),
		owedToHostsMicroUsd: decimalString.describe(
			'Collected supply cost not posted yet to hosts that are not under a sanctions block, after open host offsets, plus claims that are mined on chain and not recorded on their channel yet'
		),
		blockedMicroUsd: decimalString.describe(
			'Blocked host money still in the payouts contract: earnings taken back for sanctions cases and held unposted earnings of blocked hosts that wait for their transfer to the Blocked Property Safe, plus anything that left the Safe before its release was recorded'
		),
		blockedInSafeMicroUsd: decimalString.describe(
			'Blocked host money the recorded transfers moved to the Blocked Property Safe and no release returned yet; not part of the free margin'
		),
		blockedSafeBalanceMicroUsd: decimalString
			.nullable()
			.describe(
				'USDC the Blocked Property Safe holds on chain, to compare with blockedInSafeMicroUsd; null when no Safe is configured'
			),
		consumptionTaxMicroUsd: decimalString.describe(
			'VAT collected from or billed to customers and not recorded as paid to the tax authority yet, including the VAT in usage that is collected before its bill is final'
		),
		refundsPendingMicroUsd: decimalString.describe(
			'Customer refunds granted that the treasury Safe has not paid out of the payouts contract yet; a refund the Safe paid counts as paid from the block of its payment, before the payment check books it'
		),
		prepaidMicroUsd: decimalString.describe(
			'Credits granted and claims collected that the teams have not used on charges yet. Reserved in full, because the host share of the charges they will pay is not known yet'
		),
		spendableMicroUsd: decimalString.describe(
			'Free margin plus the pending host reductions, minus what is owed to hosts, blocked for sanctions cases, owed as VAT, granted as refunds and prepaid by teams, never below zero: the most a new refund, credit or margin withdrawal may take. Owed, blocked, VAT, pending refunds, prepaid and spendable add up to the free margin plus the pending host reductions when nothing is short'
		),
		withdrawableMicroUsd: decimalString.describe(
			'Spendable margin that is already free on chain: the most the treasury Safe may withdraw now'
		),
		shortfallMicroUsd: decimalString.describe(
			'What the free margin and the pending host reductions lack to cover everything reserved against them; zero when they cover all of it'
		),
		treasuryAddress: evmAddress.describe(
			'Treasury Safe that receives margin withdrawals'
		),
	})
);

export type SettlementMarginDto = z.input<typeof settlementMarginSchema>;

export const withdrawSettlementMarginSchema = contract(
	'AdminWithdrawSettlementMargin',
	z.strictObject({
		amountMicroUsd: positiveDecimalString
			.optional()
			.describe(
				'Amount to withdraw to the treasury Safe, micro-USD; defaults to everything that can be withdrawn now'
			),
	})
);

export type WithdrawSettlementMarginDto = z.output<
	typeof withdrawSettlementMarginSchema
>;
