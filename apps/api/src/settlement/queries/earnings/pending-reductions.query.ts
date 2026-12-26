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

export interface PendingReduction {
	hostAddress: Address;
	amountMicroUsd: bigint;
	ref: Hex;
	transactionHashes: Hash[];
}

interface SentRow {
	transactionHash: Hash | null;
	replacedTransactionHashes: Hash[] | null;
}

interface PendingReductionRow extends SentRow {
	hostAddress: Address;
	amountMicroUsd: string;
	ref: Hex;
}

export function sentHashes(row: SentRow): Hash[] {
	return row.transactionHash === null
		? []
		: [row.transactionHash, ...(row.replacedTransactionHashes ?? [])];
}

export async function pendingReductions(
	manager: EntityManager,
	hostAddresses: readonly Address[]
): Promise<PendingReduction[]> {
	if (hostAddresses.length === 0) return [];
	const rows = await manager.execute<PendingReductionRow[]>(
		`SELECT reduction."hostAddress",
			reduction."amountMicroUsd"::text AS "amountMicroUsd",
			reduction.ref,
			sent."transactionHash",
			sent."replacedTransactionHashes"
		 FROM earnings_reduction reduction
		 LEFT JOIN settlement_transaction sent ON sent.id = reduction."transactionId"
		 WHERE reduction."hostAddress" IN (?) AND reduction."settledAt" IS NULL
		 ORDER BY reduction."createdAt", reduction.id`,
		[[...new Set(hostAddresses)]]
	);
	return rows.map((row) => ({
		hostAddress: row.hostAddress,
		amountMicroUsd: BigInt(row.amountMicroUsd),
		ref: row.ref,
		transactionHashes: sentHashes(row),
	}));
}
