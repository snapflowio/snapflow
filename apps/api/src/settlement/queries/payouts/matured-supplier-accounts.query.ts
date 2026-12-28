/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { EscrowIdentity } from '../../types/escrow.types';

export async function maturedSupplierAccountIds(
	manager: EntityManager,
	payouts: EscrowIdentity,
	chainNow: Date,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT account.id
		 FROM supplier_account account
		 WHERE account."chainId" = ? AND account."contractAddress" = ?
		   AND account."lockedMicroUsd" > 0
		   AND account."nextUnlockAt" <= ?
		 ORDER BY account."nextUnlockAt" ASC, account.id ASC
		 LIMIT ?`,
		[payouts.chainId, payouts.contractAddress, chainNow, limit]
	);
	return rows.map(({ id }) => id);
}
