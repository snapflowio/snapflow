/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address, Hash, Hex } from 'viem';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import { BlockedPropertyBatchKind } from '../../enums/sanctions/blocked-property-batch-kind.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import type { BlockedPosition } from '../../utils/earnings/spendable-margin.util';
import { CHANNEL_PREPAID_SQL } from '../channels/charge-amounts.query';
import { type PendingReduction, sentHashes } from './pending-reductions.query';

interface BlockedPositionRow {
	caseId: string;
	organizationId: string;
	reducedMicroUsd: string;
	transferredEarningsMicroUsd: string;
	transferredUnpostedMicroUsd: string;
}

export async function blockedPositions(
	manager: EntityManager
): Promise<BlockedPosition[]> {
	const rows = await manager.execute<BlockedPositionRow[]>(
		`SELECT sanctions_case.id AS "caseId", sanctions_case."organizationId",
			COALESCE(reduced.amount, 0)::text AS "reducedMicroUsd",
			COALESCE(moved.earnings, 0)::text AS "transferredEarningsMicroUsd",
			COALESCE(moved.unposted, 0)::text AS "transferredUnpostedMicroUsd"
		 FROM sanctions_case
		 LEFT JOIN (
			SELECT reduction."sanctionsCaseId",
				SUM(COALESCE(reduction."reducedMicroUsd", reduction."amountMicroUsd")) AS amount
			FROM earnings_reduction reduction
			WHERE reduction.reason = ?
			GROUP BY reduction."sanctionsCaseId"
		 ) reduced ON reduced."sanctionsCaseId" = sanctions_case.id
		 LEFT JOIN (
			SELECT batch."caseId",
				SUM(batch."earningsMicroUsd") AS earnings,
				SUM(batch."unpostedMicroUsd") AS unposted
			FROM blocked_property_batch batch
			WHERE batch.kind = ? AND batch."executedAt" IS NOT NULL
			GROUP BY batch."caseId"
		 ) moved ON moved."caseId" = sanctions_case.id
		 WHERE sanctions_case."organizationId" IS NOT NULL
		   AND (reduced.amount > 0 OR moved."caseId" IS NOT NULL)
		   AND NOT EXISTS (
			SELECT 1 FROM blocked_property_batch released
			WHERE released."caseId" = sanctions_case.id
			  AND released.kind = ?
			  AND released."executedAt" IS NOT NULL
		   )
		 ORDER BY sanctions_case.id`,
		[
			EarningsReductionReason.SANCTIONS_BLOCK,
			BlockedPropertyBatchKind.TRANSFER,
			BlockedPropertyBatchKind.RELEASE,
		]
	);
	return rows.map((row) => ({
		caseId: row.caseId,
		organizationId: row.organizationId,
		reducedMicroUsd: BigInt(row.reducedMicroUsd),
		transferredEarningsMicroUsd: BigInt(row.transferredEarningsMicroUsd),
		transferredUnpostedMicroUsd: BigInt(row.transferredUnpostedMicroUsd),
	}));
}

export interface RefundAwaitingTreasury {
	id: string;
	customerOrganizationId: string;
	amountMicroUsd: string;
}

export function refundsAwaitingTreasury(
	manager: EntityManager,
	exceptRefundId: string | null
): Promise<RefundAwaitingTreasury[]> {
	return manager.execute<RefundAwaitingTreasury[]>(
		`SELECT refund.id, refund."customerOrganizationId",
			refund."amountMicroUsd"::text AS "amountMicroUsd"
		 FROM customer_refund refund
		 WHERE refund.status = ? AND refund.remedy = ?
		   AND refund.id IS DISTINCT FROM ?::uuid
		 ORDER BY refund."createdAt", refund.id`,
		[
			CustomerRefundStatus.AWAITING_TREASURY,
			CustomerRefundRemedy.REFUND,
			exceptRefundId,
		]
	);
}

export interface ChannelFunds {
	prepaidMicroUsd: bigint;
	claimedMicroUsd: ReadonlyMap<string, bigint>;
}

export async function channelFunds(
	manager: EntityManager,
	escrow: EscrowIdentity,
	channelIds: readonly string[]
): Promise<ChannelFunds> {
	const [row] = await manager.execute<
		{ prepaid: string; claimed: Record<string, string> }[]
	>(
		`SELECT COALESCE(SUM(${CHANNEL_PREPAID_SQL}), 0)::text AS prepaid,
			COALESCE(
				jsonb_object_agg(channel."channelId", channel."claimedMicroUsd"::text)
					FILTER (WHERE channel."channelId" = ANY(ARRAY[?]::text[])),
				'{}'::jsonb
			) AS claimed
		 FROM payment_channel channel
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?`,
		[[...channelIds], escrow.chainId, escrow.contractAddress]
	);
	return {
		prepaidMicroUsd: BigInt(row.prepaid),
		claimedMicroUsd: new Map(
			Object.entries(row.claimed).map(([channelId, claimed]) => [
				channelId,
				BigInt(claimed),
			])
		),
	};
}

export interface MarginPendingReduction extends PendingReduction {
	sanctionsCaseId: string | null;
	reserved: boolean;
}

interface MarginPendingReductionRow {
	hostAddress: Address;
	amountMicroUsd: string;
	ref: Hex;
	sanctionsCaseId: string | null;
	reserved: boolean;
	transactionHash: Hash | null;
	replacedTransactionHashes: Hash[] | null;
}

export async function marginPendingReductions(
	manager: EntityManager,
	exceptRefundId: string | null
): Promise<MarginPendingReduction[]> {
	const rows = await manager.execute<MarginPendingReductionRow[]>(
		`SELECT reduction."hostAddress",
			reduction."amountMicroUsd"::text AS "amountMicroUsd",
			reduction.ref,
			reduction."sanctionsCaseId",
			(reduction.reason = ? OR COALESCE(
				refund.status IN (?) AND refund.id IS DISTINCT FROM ?::uuid,
				false
			)) AS reserved,
			sent."transactionHash",
			sent."replacedTransactionHashes"
		 FROM earnings_reduction reduction
		 LEFT JOIN customer_refund refund ON refund.id = reduction."customerRefundId"
		 LEFT JOIN settlement_transaction sent ON sent.id = reduction."transactionId"
		 WHERE reduction."settledAt" IS NULL
		 ORDER BY reduction."createdAt", reduction.id`,
		[
			EarningsReductionReason.SANCTIONS_BLOCK,
			[CustomerRefundStatus.AWAITING_TREASURY, CustomerRefundStatus.PAID],
			exceptRefundId,
		]
	);
	return rows.map((row) => ({
		hostAddress: row.hostAddress,
		amountMicroUsd: BigInt(row.amountMicroUsd),
		ref: row.ref,
		sanctionsCaseId: row.sanctionsCaseId,
		reserved: row.reserved,
		transactionHashes: sentHashes(row),
	}));
}
