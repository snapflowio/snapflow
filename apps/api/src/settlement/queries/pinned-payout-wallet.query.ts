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
import type { EscrowIdentity } from '../types/escrow.types';

export async function payoutWalletPinned(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string,
	wallet: Address
): Promise<boolean> {
	const rows = await manager.execute<{ pinned: number }[]>(
		`SELECT 1 AS pinned
		 FROM escrow_account account
		 JOIN machine_host_key k ON k.address = account.address
		 JOIN machine m ON m.id = k."machineId"
		 WHERE account."chainId" = ? AND account."contractAddress" = ?
		   AND m."organizationId" = ?
		   AND (account."payoutAddress" = ? OR account."pendingPayoutAddress" = ?)
		 LIMIT 1`,
		[escrow.chainId, escrow.contractAddress, organizationId, wallet, wallet]
	);
	return rows.length > 0;
}
