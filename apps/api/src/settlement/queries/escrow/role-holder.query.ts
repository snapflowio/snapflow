/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address, Hex } from 'viem';
import { ROLE_GRANTED_EVENT } from '../../constants/escrow.constants';
import type { EscrowIdentity } from '../../types/escrow.types';

export async function latestRoleHolder(
	manager: EntityManager,
	escrow: EscrowIdentity,
	role: Hex
): Promise<Address | null> {
	const [row] = await manager.execute<{ account: Address }[]>(
		`SELECT event.args->>'account' AS account
		 FROM settlement_event event
		 WHERE event."chainId" = ? AND event."contractAddress" = ?
		   AND event.kind = ? AND event.args->>'role' = ?
		 ORDER BY event."blockNumber" DESC, event."logIndex" DESC
		 LIMIT 1`,
		[escrow.chainId, escrow.contractAddress, ROLE_GRANTED_EVENT, role]
	);
	return row?.account ?? null;
}
