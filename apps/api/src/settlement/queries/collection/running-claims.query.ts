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
import { CollectionRunStatus } from '../../enums/collection/collection-run-status.enum';

export interface RunningClaim {
	transactionHashes: Hash[];
}

interface RunningClaimRow {
	transactionHash: Hash;
	replacedTransactionHashes: Hash[] | null;
}

export async function runningClaims(
	manager: EntityManager
): Promise<RunningClaim[]> {
	const rows = await manager.execute<RunningClaimRow[]>(
		`SELECT sent."transactionHash", sent."replacedTransactionHashes"
		 FROM collection_run run
		 CROSS JOIN LATERAL jsonb_array_elements_text(run."transactionIds") AS claim(id)
		 JOIN settlement_transaction sent ON sent.id = claim.id::uuid
		 WHERE run.status = ?
		 ORDER BY sent."signedAt", sent.id`,
		[CollectionRunStatus.RUNNING]
	);
	return rows.map((row) => ({
		transactionHashes: [
			row.transactionHash,
			...(row.replacedTransactionHashes ?? []),
		],
	}));
}
