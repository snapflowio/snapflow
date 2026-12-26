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
import { AutoSweep } from '../../entities/auto-sweep/auto-sweep.entity';
import { EscrowAutoSweep } from '../../entities/escrow/escrow-auto-sweep.entity';
import { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import type { EscrowIdentity } from '../../types/escrow.types';

export interface EnabledAutoSweep {
	organizationId: string;
	walletAddress: Address;
	terms: EscrowAutoSweep;
	operation: AutoSweep | null;
}

export interface AutoSweepState {
	terms: EscrowAutoSweep | null;
	operation: AutoSweep | null;
}

export async function autoSweepState(
	manager: EntityManager,
	router: EscrowIdentity,
	organizationId: string,
	walletAddress: Address | null
): Promise<AutoSweepState> {
	const [terms, operation] = await Promise.all([
		walletAddress
			? manager.findOne(EscrowAutoSweep, {
					...router,
					customerAddress: walletAddress,
				})
			: null,
		manager.findOne(AutoSweep, { organizationId }),
	]);
	return { terms, operation };
}

export async function enabledAutoSweeps(
	manager: EntityManager,
	router: EscrowIdentity
): Promise<EnabledAutoSweep[]> {
	const sweeps = await manager.find(EscrowAutoSweep, router);
	if (sweeps.length === 0) return [];
	const organizationOf = new Map(
		(
			await manager.find(
				TeamWallet,
				{
					chainId: router.chainId,
					safeAddress: { $in: sweeps.map((each) => each.customerAddress) },
				},
				{ fields: ['organizationId', 'safeAddress'] }
			)
		).flatMap(({ organizationId, safeAddress }) =>
			organizationId ? [[safeAddress, organizationId] as const] : []
		)
	);
	const operationOf = new Map(
		(
			await manager.find(AutoSweep, {
				organizationId: { $in: [...organizationOf.values()] },
			})
		).map((operation) => [operation.organizationId, operation])
	);
	return sweeps.flatMap((terms): EnabledAutoSweep[] => {
		const organizationId = organizationOf.get(terms.customerAddress);
		if (!organizationId) return [];
		return [
			{
				organizationId,
				walletAddress: terms.customerAddress,
				terms,
				operation: operationOf.get(organizationId) ?? null,
			},
		];
	});
}
