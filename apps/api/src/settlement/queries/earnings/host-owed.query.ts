/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Hex } from 'viem';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import type { HostOwed } from '../../utils/earnings/spendable-margin.util';
import {
	CHARGE_IS_POSTABLE_SQL,
	CHARGE_POSTABLE_SQL,
} from '../channels/charge-amounts.query';

export interface SentPosting {
	id: string;
	collectionRef: Hex;
}

const NO_POSTINGS_SQL = 'FALSE';
const THESE_POSTINGS_SQL = 'posting.id IN (?)';

export function sentPostings(manager: EntityManager): Promise<SentPosting[]> {
	return manager.execute<SentPosting[]>(
		`SELECT posting.id, posting."collectionRef"
		 FROM earnings_posting posting
		 WHERE posting.status = ?
		 ORDER BY posting."createdAt", posting.id`,
		[EarningsPostingStatus.SENT]
	);
}

interface HostOwedRow {
	hostOrganizationId: string;
	postableMicroUsd: string;
	owedMicroUsd: string;
}

export async function collectedOwedToHosts(
	manager: EntityManager,
	escrow: EscrowIdentity,
	now: Date,
	minedPostingIds: readonly string[]
): Promise<HostOwed[]> {
	const rows = await manager.execute<HostOwedRow[]>(
		`SELECT owed."hostOrganizationId",
			owed.amount::text AS "postableMicroUsd",
			GREATEST(owed.amount - COALESCE(offsets.amount, 0) - COALESCE(mined.amount, 0), 0)::text AS "owedMicroUsd"
		 FROM (
			SELECT charge."hostOrganizationId", SUM(${CHARGE_POSTABLE_SQL}) AS amount
			FROM payment_channel_charge charge
			JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
			WHERE channel."chainId" = ? AND channel."contractAddress" = ?
			  AND ${CHARGE_IS_POSTABLE_SQL}
			GROUP BY charge."hostOrganizationId"
		 ) owed
		 LEFT JOIN (
			SELECT "hostOrganizationId", SUM("remainingMicroUsd") AS amount
			FROM host_offset
			WHERE "remainingMicroUsd" > 0 AND "expiresAt" > ?
			GROUP BY "hostOrganizationId"
		 ) offsets ON offsets."hostOrganizationId" = owed."hostOrganizationId"
		 LEFT JOIN (
			SELECT item."hostOrganizationId", SUM(item."amountMicroUsd"::numeric) AS amount
			FROM earnings_posting posting
			CROSS JOIN LATERAL jsonb_to_recordset(posting.plan) AS item(
				"hostOrganizationId" uuid, "amountMicroUsd" text
			)
			WHERE posting.status = ?
			  AND ${minedPostingIds.length > 0 ? THESE_POSTINGS_SQL : NO_POSTINGS_SQL}
			GROUP BY item."hostOrganizationId"
		 ) mined ON mined."hostOrganizationId" = owed."hostOrganizationId"
		 ORDER BY owed."hostOrganizationId"`,
		[
			escrow.chainId,
			escrow.contractAddress,
			now,
			EarningsPostingStatus.SENT,
			...(minedPostingIds.length > 0 ? [[...minedPostingIds]] : []),
		]
	);
	return rows.map((row) => ({
		hostOrganizationId: row.hostOrganizationId,
		postableMicroUsd: BigInt(row.postableMicroUsd),
		owedMicroUsd: BigInt(row.owedMicroUsd),
	}));
}
