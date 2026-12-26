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

export async function voucherIssueLagSeconds(
	manager: EntityManager,
	escrow: EscrowIdentity
): Promise<number> {
	const [row] = await manager.execute<{ lag: number }[]>(
		`SELECT COALESCE(EXTRACT(EPOCH FROM clock_timestamp() - MIN(channel."nextIssueAt")), 0)::float8 AS lag
		 FROM payment_channel channel
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND channel."nextIssueAt" <= clock_timestamp()`,
		[escrow.chainId, escrow.contractAddress]
	);
	return row?.lag ?? 0;
}
