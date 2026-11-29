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

interface ChannelCount {
	count: number;
}

export async function openChannelsForOtherFeeReceivers(
	manager: EntityManager,
	escrow: EscrowIdentity,
	feeReceiver: Address
): Promise<number> {
	const [row] = await manager.execute<ChannelCount[]>(
		`select count(*)::int as "count"
		from "payment_channel"
		where "chainId" = ?
			and lower("contractAddress") = lower(?)
			and lower("feeReceiverAddress") <> lower(?)
			and ("nextIssueAt" is not null or "issuedMicroUsd" > "claimedMicroUsd")`,
		[escrow.chainId, escrow.contractAddress, feeReceiver]
	);
	return row?.count ?? 0;
}
