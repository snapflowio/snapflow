/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import { DEPOSITED_EVENT } from '../../constants/escrow.constants';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';
import type { EscrowIdentity } from '../../types/escrow.types';

const METERED_KINDS = [ChargeKind.COMPUTE, ChargeKind.VOLUME];

export const CHANNEL_UNSIGNED_SQL = `channel."chargedMicroUsd" - channel."unsignedWrittenOffMicroUsd" - channel."signedMicroUsd"`;

export const CHANNEL_SIGNED_OPEN_SQL = `channel."signedMicroUsd" - channel."claimedMicroUsd" - channel."writtenOffMicroUsd"`;

export interface UnsignedUsage {
	paymentChannelId: string;
	customerOrganizationId: string;
	unsignedMicroUsd: bigint;
	organizationDeleted: boolean;
	suspended: boolean;
	unsignedSince: Date;
}

interface UnsignedUsageRow
	extends Omit<UnsignedUsage, 'unsignedMicroUsd' | 'unsignedSince'> {
	unsignedMicroUsd: string;
	unsignedSince: unknown;
}

export async function unsignedUsage(
	manager: EntityManager,
	escrow: EscrowIdentity,
	chainNow: Date,
	paymentChannelId: string | null = null
): Promise<UnsignedUsage[]> {
	const rows = await manager.execute<UnsignedUsageRow[]>(
		`SELECT channel.id AS "paymentChannelId", channel."customerOrganizationId",
			(${CHANNEL_UNSIGNED_SQL})::text AS "unsignedMicroUsd",
			organization."deletedAt" IS NOT NULL AS "organizationDeleted",
			COALESCE(account."suspensionEndsAt" > ?, false) AS suspended,
			GREATEST(
				channel."coveredAt",
				voucher."signedAt",
				(
					SELECT MAX(event."blockTimestamp")
					FROM settlement_event event
					WHERE event."customerOrganizationId" = channel."customerOrganizationId"
					  AND event."chainId" = channel."chainId"
					  AND event.kind = ?
				),
				(
					SELECT LEAST(state."claimsFrozenUntil", ?)
					FROM escrow_contract_state state
					WHERE state."chainId" = channel."chainId"
					  AND state."contractAddress" = channel."contractAddress"
					  AND state."claimsFrozenUntil" IS NOT NULL
				)
			) AS "unsignedSince"
		 FROM payment_channel channel
		 JOIN organization ON organization.id = channel."customerOrganizationId"
		 LEFT JOIN payment_voucher voucher ON voucher.id = channel."latestVoucherId"
		 LEFT JOIN escrow_account account
			ON account."chainId" = channel."chainId"
			AND account."contractAddress" = channel."contractAddress"
			AND account.address = channel."customerAddress"
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND channel.id = COALESCE(?::uuid, channel.id)
		   AND ${CHANNEL_UNSIGNED_SQL} > 0
		   AND ${CHANNEL_SIGNED_OPEN_SQL} <= 0
		   AND NOT EXISTS (
			SELECT 1 FROM payment_channel_charge charge
			WHERE charge."paymentChannelId" = channel.id
			  AND charge.kind IN (?)
			  AND charge."settledAt" IS NULL
		   )
		 ORDER BY channel.id`,
		[
			chainNow,
			DEPOSITED_EVENT,
			chainNow,
			escrow.chainId,
			escrow.contractAddress,
			paymentChannelId,
			METERED_KINDS,
		]
	);
	return rows.map((row) => ({
		...row,
		unsignedMicroUsd: BigInt(row.unsignedMicroUsd),
		unsignedSince: parseDatabaseTimestamp(row.unsignedSince),
	}));
}
