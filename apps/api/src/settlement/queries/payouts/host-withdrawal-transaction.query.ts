/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Hash } from 'viem';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';

export async function hostWithdrawalTransactionId(
	manager: EntityManager,
	chainId: number,
	transactionHash: Hash
): Promise<string | null> {
	const [row] = await manager.execute<{ id: string }[]>(
		`SELECT id FROM settlement_transaction
		 WHERE "chainId" = ? AND kind = ?
		   AND ("transactionHash" = ? OR "replacedTransactionHashes" @> ?::jsonb)
		 LIMIT 1`,
		[
			chainId,
			SettlementTransactionKind.HOST_WITHDRAWAL,
			transactionHash,
			JSON.stringify([transactionHash]),
		]
	);
	return row?.id ?? null;
}
