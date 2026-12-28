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
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import type { PostingHeldReason } from '../../enums/channels/posting-held-reason.enum';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';
import {
	CHANNEL_PREPAID_SQL,
	CHARGE_IS_UNCOVERED_SQL,
	CHARGE_IS_UNPOSTED_SQL,
	CHARGE_UNCOVERED_SQL,
	CHARGE_UNPOSTED_SQL,
	chargeFundedUnpostedSql,
} from '../channels/charge-amounts.query';

export interface UnpostedAmounts {
	fundedMicroUsd: string;
	heldMicroUsd: string;
	unsignedMicroUsd: string;
}

export interface UnpostedEarnings extends UnpostedAmounts {
	heldReason: PostingHeldReason | null;
	lastPostedAt: Date | null;
}

export interface HeldReasonCount {
	reason: PostingHeldReason;
	charges: number;
	amountMicroUsd: string;
}

const HostScope = {
	ADDRESS: 'charge."hostAddress"',
	ORGANIZATION: 'charge."hostOrganizationId"',
} as const;

type HostScope = (typeof HostScope)[keyof typeof HostScope];

const SIGNED_COVER_SQL =
	'COALESCE(LEAST(tail.uncovered, GREATEST(tail.funded - tail.ahead, 0)), 0)';

const FUNDED_UNPOSTED_SQL = chargeFundedUnpostedSql(SIGNED_COVER_SQL);

function unpostedChargesSql(scope: HostScope): string {
	return `WITH host_charge AS (
			SELECT charge.id, charge."paymentChannelId"
			FROM payment_channel_charge charge
			WHERE ${scope} = ? AND ${CHARGE_IS_UNPOSTED_SQL}
		), tail AS (
			SELECT charge.id,
				${CHARGE_UNCOVERED_SQL} AS uncovered,
				COALESCE(SUM(${CHARGE_UNCOVERED_SQL}) OVER (
					PARTITION BY charge."paymentChannelId"
					ORDER BY charge."startedAt", charge.id
					ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
				), 0) AS ahead,
				GREATEST(channel."signedMicroUsd" - channel."claimedMicroUsd" - channel."writtenOffMicroUsd", 0)
					+ ${CHANNEL_PREPAID_SQL} AS funded
			FROM payment_channel_charge charge
			JOIN payment_channel channel ON channel.id = charge."paymentChannelId"
			WHERE charge."paymentChannelId" IN (SELECT "paymentChannelId" FROM host_charge)
			  AND ${CHARGE_IS_UNCOVERED_SQL}
		), unposted AS (
			SELECT charge."postingHeldReason" AS reason,
				${FUNDED_UNPOSTED_SQL} AS funded,
				${CHARGE_UNPOSTED_SQL} AS amount
			FROM payment_channel_charge charge
			LEFT JOIN tail ON tail.id = charge.id
			WHERE charge.id IN (SELECT id FROM host_charge)
		)`;
}

function unpostedAmountsSql(scope: HostScope): string {
	return `${unpostedChargesSql(scope)}
		SELECT COALESCE(SUM(funded) FILTER (WHERE reason IS NULL), 0)::text AS "fundedMicroUsd",
			COALESCE(SUM(funded) FILTER (WHERE reason IS NOT NULL), 0)::text AS "heldMicroUsd",
			COALESCE(SUM(amount - funded), 0)::text AS "unsignedMicroUsd"
		FROM unposted`;
}

async function unpostedAmounts(
	manager: EntityManager,
	scope: HostScope,
	reference: string
): Promise<UnpostedAmounts> {
	const [row] = await manager.execute<UnpostedAmounts[]>(
		unpostedAmountsSql(scope),
		[reference]
	);
	return row;
}

export async function hostUnpostedEarnings(
	manager: EntityManager,
	hostAddress: Address
): Promise<UnpostedEarnings> {
	const amounts = await unpostedAmounts(
		manager,
		HostScope.ADDRESS,
		hostAddress
	);
	const [row] = await manager.execute<
		{ heldReason: PostingHeldReason | null; lastPostedAt: unknown }[]
	>(
		`SELECT
			(
				SELECT charge."postingHeldReason"
				FROM payment_channel_charge charge
				WHERE charge."hostAddress" = ? AND ${CHARGE_IS_UNPOSTED_SQL}
				  AND charge."postingHeldReason" IS NOT NULL
				ORDER BY charge."startedAt", charge.id
				LIMIT 1
			) AS "heldReason",
			(
				SELECT MAX(posting."postedAt")
				FROM earnings_posting_item item
				JOIN earnings_posting posting ON posting.id = item."postingId"
				WHERE item."hostAddress" = ? AND posting.status = ?
			) AS "lastPostedAt"`,
		[hostAddress, hostAddress, EarningsPostingStatus.CONFIRMED]
	);
	return {
		...amounts,
		heldReason: row.heldReason,
		lastPostedAt:
			row.lastPostedAt === null
				? null
				: parseDatabaseTimestamp(row.lastPostedAt),
	};
}

export function organizationUnpostedEarnings(
	manager: EntityManager,
	organizationId: string
): Promise<UnpostedAmounts> {
	return unpostedAmounts(manager, HostScope.ORGANIZATION, organizationId);
}

export function organizationHeldReasons(
	manager: EntityManager,
	organizationId: string
): Promise<HeldReasonCount[]> {
	return manager.execute<HeldReasonCount[]>(
		`${unpostedChargesSql(HostScope.ORGANIZATION)}
		 SELECT reason, COUNT(*)::int AS charges, SUM(funded)::text AS "amountMicroUsd"
		 FROM unposted
		 WHERE reason IS NOT NULL AND funded > 0
		 GROUP BY reason
		 ORDER BY reason`,
		[organizationId]
	);
}
