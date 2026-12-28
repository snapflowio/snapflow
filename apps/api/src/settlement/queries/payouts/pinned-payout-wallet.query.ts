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

export async function payoutWalletPinned(
	manager: EntityManager,
	payouts: EscrowIdentity,
	organizationId: string,
	wallet: Address
): Promise<boolean> {
	const rows = await manager.execute<{ pinned: number }[]>(
		`SELECT 1 AS pinned
		 FROM supplier_account account
		 WHERE account."chainId" = ? AND account."contractAddress" = ?
		   AND account."hostOrganizationId" = ?
		   AND (account."payoutAddress" = ? OR account."pendingPayoutAddress" = ?)
		 LIMIT 1`,
		[payouts.chainId, payouts.contractAddress, organizationId, wallet, wallet]
	);
	return rows.length > 0;
}
