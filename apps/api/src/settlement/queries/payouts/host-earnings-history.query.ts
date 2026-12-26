/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ObjectQuery, raw } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type {
	HostMachineEarningsDto,
	HostPostingChargeDto,
} from '../../dto/payouts/host-earnings.dto';
import type { EarningsPostingItem } from '../../entities/earnings/earnings-posting-item.entity';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';

export type PostingChargeRow = HostPostingChargeDto & { postingItemId: string };

export interface HostYearTotals {
	postedMicroUsd: string;
	withdrawnMicroUsd: string;
}

export function postedByFilter(at: Date): ObjectQuery<EarningsPostingItem> {
	return {
		[raw(
			(alias: string) => `EXISTS (
	SELECT 1
	FROM earnings_posting posting
	WHERE posting.id = ${alias}."postingId"
	  AND posting."postedAt" <= ?
)`,
			[at]
		)]: true,
	};
}

export function postingCharges(
	manager: EntityManager,
	postingItemIds: readonly string[]
): Promise<PostingChargeRow[]> {
	if (postingItemIds.length === 0) return Promise.resolve([]);
	return manager.execute<PostingChargeRow[]>(
		`SELECT allocation."postingItemId",
			allocation."chargeId",
			charge.kind,
			charge."workloadId",
			allocation."amountMicroUsd"::text AS "amountMicroUsd"
		 FROM earnings_allocation allocation
		 JOIN payment_channel_charge charge ON charge.id = allocation."chargeId"
		 WHERE allocation."postingItemId" = ANY(ARRAY[?]::uuid[])
		 ORDER BY charge."startedAt", charge.id`,
		[[...postingItemIds]]
	);
}

export function hostMachineEarnings(
	manager: EntityManager,
	organizationId: string
): Promise<HostMachineEarningsDto[]> {
	return manager.execute<HostMachineEarningsDto[]>(
		`SELECT item."machineId",
			SUM(item."amountMicroUsd")::text AS "postedMicroUsd"
		 FROM earnings_posting_item item
		 JOIN earnings_posting posting ON posting.id = item."postingId"
		 WHERE item."hostOrganizationId" = ? AND posting.status = ?
		 GROUP BY item."machineId"
		 ORDER BY item."machineId"`,
		[organizationId, EarningsPostingStatus.CONFIRMED]
	);
}

export async function hostYearTotals(
	manager: EntityManager,
	organizationId: string,
	chainId: number,
	yearStart: Date
): Promise<HostYearTotals> {
	const [row] = await manager.execute<HostYearTotals[]>(
		`SELECT
			COALESCE((
				SELECT SUM(item."amountMicroUsd")
				FROM earnings_posting_item item
				JOIN earnings_posting posting ON posting.id = item."postingId"
				WHERE item."hostOrganizationId" = ? AND posting.status = ?
				  AND posting."postedAt" >= ?
			), 0)::text AS "postedMicroUsd",
			COALESCE((
				SELECT SUM(withdrawal."amountMicroUsd" + withdrawal."relayFeeMicroUsd")
				FROM host_withdrawal withdrawal
				WHERE withdrawal."hostOrganizationId" = ? AND withdrawal."chainId" = ?
				  AND withdrawal."blockTime" >= ?
			), 0)::text AS "withdrawnMicroUsd"`,
		[
			organizationId,
			EarningsPostingStatus.CONFIRMED,
			yearStart,
			organizationId,
			chainId,
			yearStart,
		]
	);
	return row;
}
