/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address, Hash } from 'viem';
import { microUsd } from '../utils/escrow/escrow-amount.util';

const RECORDED_SQL = `
	SELECT COALESCE(SUM(refund."amountMicroUsd"), 0)::text AS total
	FROM "payment_channel_refund" refund
	INNER JOIN "payment_channel" channel ON channel.id = refund."paymentChannelId"
	WHERE refund."transactionHash" = ?
	  AND lower(channel."customerAddress") = lower(?)`;

export async function refundTransferRecorded(
	manager: EntityManager,
	transactionHash: Hash,
	recipient: Address
): Promise<bigint> {
	const [row] = await manager.execute<{ total: string }[]>(RECORDED_SQL, [
		transactionHash,
		recipient,
	]);
	return row ? microUsd(row.total) : 0n;
}
