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
import type { EscrowIdentity } from '../../types/escrow.types';
import {
	CHANNEL_PREPAID_SQL,
	CHARGE_IS_UNCOVERED_SQL,
	CHARGE_UNCOVERED_SQL,
} from './charge-amounts.query';

const CHANNEL_UNCOVERED_SQL = `COALESCE((
	SELECT SUM(${CHARGE_UNCOVERED_SQL})
	FROM payment_channel_charge charge
	WHERE charge."paymentChannelId" = channel.id AND ${CHARGE_IS_UNCOVERED_SQL}
), 0)`;

export async function customerCredit(
	manager: EntityManager,
	escrow: EscrowIdentity,
	customerAddress: Address
): Promise<bigint> {
	const [row] = await manager.execute<{ credit: string }[]>(
		`SELECT COALESCE(SUM(GREATEST(${CHANNEL_PREPAID_SQL} - ${CHANNEL_UNCOVERED_SQL}, 0)), 0)::text AS credit
		 FROM payment_channel channel
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND channel."customerAddress" = ?`,
		[escrow.chainId, escrow.contractAddress, customerAddress]
	);
	return row ? BigInt(row.credit) : 0n;
}
