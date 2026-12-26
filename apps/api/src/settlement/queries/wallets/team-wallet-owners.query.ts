/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import type { EscrowIdentity } from '../../types/escrow.types';

type ChainScope = Pick<EscrowIdentity, 'chainId'>;

export async function teamWalletOrganizations(
	manager: EntityManager,
	chain: ChainScope,
	addresses: readonly Address[]
): Promise<Map<Address, string>> {
	if (addresses.length === 0) return new Map();
	const wallets = await manager.find(
		TeamWallet,
		{
			chainId: chain.chainId,
			safeAddress: { $in: [...new Set(addresses)] },
			organizationId: { $ne: null },
		},
		{ fields: ['organizationId', 'safeAddress'] }
	);
	return new Map(
		wallets.flatMap((wallet) =>
			wallet.organizationId
				? [[wallet.safeAddress, wallet.organizationId] as const]
				: []
		)
	);
}

export async function teamWalletAddress(
	manager: EntityManager,
	chain: ChainScope,
	organizationId: string,
	lockMode?: LockMode
): Promise<Address | null> {
	const wallet = await manager.findOne(
		TeamWallet,
		{ chainId: chain.chainId, organizationId },
		{ fields: ['safeAddress'], lockMode }
	);
	return wallet?.safeAddress ?? null;
}
