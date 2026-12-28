/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { type Address, getAddress, type Hash } from 'viem';
import {
	DEPOSITED_EVENT,
	ROUTED_DEPOSIT_EVENT,
} from '../../constants/escrow.constants';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import type { EscrowIdentity } from '../../types/escrow.types';

export function unprocessedDeposits(
	manager: EntityManager,
	escrow: EscrowIdentity,
	organizationId: string
): Promise<SettlementEvent[]> {
	return manager.find(
		SettlementEvent,
		{
			...escrow,
			kind: DEPOSITED_EVENT,
			processedAt: null,
			customerOrganizationId: organizationId,
		},
		{
			orderBy: { blockNumber: QueryOrder.DESC, logIndex: QueryOrder.DESC },
		}
	);
}

export async function routedDepositPayers(
	manager: EntityManager,
	escrow: EscrowIdentity,
	transactionHashes: readonly Hash[]
): Promise<Map<Hash, Address>> {
	if (transactionHashes.length === 0) return new Map();
	const routed = await manager.find(
		SettlementEvent,
		{
			chainId: escrow.chainId,
			kind: ROUTED_DEPOSIT_EVENT,
			transactionHash: { $in: [...new Set(transactionHashes)] },
		},
		{ fields: ['transactionHash', 'args'] }
	);
	return new Map(
		routed.map((event) => [event.transactionHash, getAddress(event.args.payer)])
	);
}
