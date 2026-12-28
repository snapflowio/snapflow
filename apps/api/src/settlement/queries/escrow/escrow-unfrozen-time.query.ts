/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { EscrowContractState } from '../../entities/escrow/escrow-contract-state.entity';
import type { EscrowIdentity } from '../../types/escrow.types';
import {
	claimsFrozenAt,
	unfrozenSecondsAt,
} from '../../utils/escrow/claims-freeze.util';

export interface EscrowUnfrozenClock {
	unfrozenSeconds: bigint;
	frozen: boolean;
}

function contractState(
	manager: EntityManager,
	{ chainId, contractAddress }: EscrowIdentity
): Promise<EscrowContractState | null> {
	return manager.findOne(EscrowContractState, { chainId, contractAddress });
}

export async function escrowUnfrozenSeconds(
	manager: EntityManager,
	escrow: EscrowIdentity,
	at: Date
): Promise<bigint> {
	return unfrozenSecondsAt(await contractState(manager, escrow), at);
}

export async function escrowUnfrozenClock(
	manager: EntityManager,
	escrow: EscrowIdentity,
	at: Date
): Promise<EscrowUnfrozenClock> {
	const state = await contractState(manager, escrow);
	return {
		unfrozenSeconds: unfrozenSecondsAt(state, at),
		frozen: claimsFrozenAt(state, at),
	};
}
