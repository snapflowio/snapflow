/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import { chunks } from '../../../common/utils/array-chunks.util';
import { PostingHeldReason } from '../../enums/channels/posting-held-reason.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import type {
	OpenOffset,
	PostableCharge,
} from '../../utils/earnings/earnings-allocation.util';
import { CHARGE_IS_POSTABLE_SQL } from '../channels/charge-amounts.query';

const HOLD_UPDATE_BATCH_SIZE = 1_000;

export interface PostableHostRow {
	hostAddress: Address;
	hostOrganizationId: string;
	payoutPinned: boolean;
}

export interface PostableChargeRow extends PostableCharge {
	postingHeldReason: PostingHeldReason | null;
}

interface Row
	extends Omit<
		PostableChargeRow,
		| 'supplyCostMicroUsd'
		| 'collectedMicroUsd'
		| 'supplyReleasedMicroUsd'
		| 'postedMicroUsd'
	> {
	supplyCostMicroUsd: string;
	collectedMicroUsd: string;
	supplyReleasedMicroUsd: string;
	postedMicroUsd: string;
}

export function postableHosts(
	manager: EntityManager,
	escrow: EscrowIdentity,
	payouts: EscrowIdentity
): Promise<PostableHostRow[]> {
	return manager.execute<PostableHostRow[]>(
		`SELECT charge."hostAddress", charge."hostOrganizationId",
			COALESCE(bool_or(account."payoutAddress" IS NOT NULL), false) AS "payoutPinned"
		 FROM payment_channel_charge charge
		 JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
		 LEFT JOIN supplier_account account
			ON account."chainId" = ? AND account."contractAddress" = ?
		   AND account."hostAddress" = charge."hostAddress"
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND ${CHARGE_IS_POSTABLE_SQL}
		 GROUP BY charge."hostAddress", charge."hostOrganizationId"
		 ORDER BY charge."hostAddress" ASC, charge."hostOrganizationId" ASC`,
		[
			payouts.chainId,
			payouts.contractAddress,
			escrow.chainId,
			escrow.contractAddress,
		]
	);
}

const HOLD_HOST_CHARGES_SQL = `UPDATE payment_channel_charge charge
	SET "postingHeldReason" = ?, "updatedAt" = now()
	WHERE ${CHARGE_IS_POSTABLE_SQL}
	  AND charge."postingHeldReason" IS DISTINCT FROM ?`;

export async function holdUnpinnedHostCharges(
	manager: EntityManager,
	hostAddresses: readonly Address[]
): Promise<void> {
	if (hostAddresses.length === 0) return;
	const reason = PostingHeldReason.NO_PAYOUT_PIN;
	await manager.execute(
		`${HOLD_HOST_CHARGES_SQL} AND charge."hostAddress" IN (?)`,
		[reason, reason, hostAddresses]
	);
}

export async function holdOrganizationCharges(
	manager: EntityManager,
	reason: PostingHeldReason,
	hostOrganizationIds: readonly string[],
	hostAddresses: readonly Address[]
): Promise<void> {
	if (hostOrganizationIds.length === 0 || hostAddresses.length === 0) {
		return;
	}
	await manager.execute(
		`${HOLD_HOST_CHARGES_SQL}
		 AND charge."hostOrganizationId" IN (?) AND charge."hostAddress" IN (?)`,
		[reason, reason, hostOrganizationIds, hostAddresses]
	);
}

export async function storeChargeHolds(
	manager: EntityManager,
	reason: PostingHeldReason | null,
	chargeIds: readonly string[]
): Promise<void> {
	for (const ids of chunks(chargeIds, HOLD_UPDATE_BATCH_SIZE)) {
		await manager.execute(
			`UPDATE payment_channel_charge
			 SET "postingHeldReason" = ?, "updatedAt" = now()
			 WHERE id IN (?) AND "postingHeldReason" IS DISTINCT FROM ?`,
			[reason, ids, reason]
		);
	}
}

export async function postableCharges(
	manager: EntityManager,
	escrow: EscrowIdentity,
	{
		hostAddresses,
		heldOrganizationIds,
	}: {
		hostAddresses: readonly Address[];
		heldOrganizationIds: readonly string[];
	},
	limit: number
): Promise<PostableChargeRow[]> {
	if (hostAddresses.length === 0) return [];
	const unheld =
		heldOrganizationIds.length === 0
			? { sql: '', parameters: [] }
			: {
					sql: 'AND charge."hostOrganizationId" NOT IN (?)',
					parameters: [heldOrganizationIds],
				};
	const rows = await manager.execute<Row[]>(
		`SELECT charge.id, charge."hostAddress", charge."hostOrganizationId", charge."machineId",
			charge."supplyCostMicroUsd"::text AS "supplyCostMicroUsd",
			charge."collectedMicroUsd"::text AS "collectedMicroUsd",
			charge."supplyReleasedMicroUsd"::text AS "supplyReleasedMicroUsd",
			charge."postedMicroUsd"::text AS "postedMicroUsd",
			charge."postingHeldReason"
		 FROM payment_channel_charge charge
		 JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND ${CHARGE_IS_POSTABLE_SQL}
		   AND charge."hostAddress" IN (?)
		   ${unheld.sql}
		 ORDER BY (charge."postingHeldReason" IS NOT NULL) ASC, charge."startedAt" ASC, charge.id ASC
		 LIMIT ?`,
		[
			escrow.chainId,
			escrow.contractAddress,
			hostAddresses,
			...unheld.parameters,
			limit,
		]
	);
	return rows.map((row) => ({
		...row,
		supplyCostMicroUsd: BigInt(row.supplyCostMicroUsd),
		collectedMicroUsd: BigInt(row.collectedMicroUsd),
		supplyReleasedMicroUsd: BigInt(row.supplyReleasedMicroUsd),
		postedMicroUsd: BigInt(row.postedMicroUsd),
	}));
}

export async function openHostOffsets(
	manager: EntityManager,
	hostOrganizationIds: readonly string[],
	now: Date
): Promise<OpenOffset[]> {
	if (hostOrganizationIds.length === 0) return [];
	const rows = await manager.execute<
		{ id: string; hostOrganizationId: string; remainingMicroUsd: string }[]
	>(
		`SELECT id, "hostOrganizationId", "remainingMicroUsd"::text AS "remainingMicroUsd"
		 FROM host_offset
		 WHERE "hostOrganizationId" IN (?) AND "remainingMicroUsd" > 0 AND "expiresAt" > ?
		 ORDER BY "createdAt" ASC, id ASC`,
		[[...new Set(hostOrganizationIds)], now]
	);
	return rows.map((row) => ({
		...row,
		remainingMicroUsd: BigInt(row.remainingMicroUsd),
	}));
}
