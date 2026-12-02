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

export async function fundingWalletPaying(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string,
	wallet: Address
): Promise<boolean> {
	const rows = await manager.execute<{ paying: number }[]>(
		`SELECT 1 AS paying
		 FROM payment_channel channel
		 JOIN payment_channel_charge charge ON charge."paymentChannelId" = channel.id
		 WHERE channel."chainId" = ? AND channel."contractAddress" = ?
		   AND channel."customerOrganizationId" = ?
		   AND channel."customerAddress" = ?
		   AND charge."endedAt" IS NULL
		 LIMIT 1`,
		[escrow.chainId, escrow.contractAddress, organizationId, wallet]
	);
	return rows.length > 0;
}
