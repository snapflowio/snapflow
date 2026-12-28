/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { minBigInt } from '../../../common/utils/fixed-point.util';
import type { EscrowContractState } from '../../entities/escrow/escrow-contract-state.entity';
import { chainSeconds } from './escrow-amount.util';

export type ClaimsFreezeState = Pick<
	EscrowContractState,
	'claimsFrozenSince' | 'claimsFrozenUntil' | 'claimsFrozenSeconds'
>;

function elapsedFrozen(freeze: ClaimsFreezeState, at: bigint): bigint {
	if (freeze.claimsFrozenSince === null || freeze.claimsFrozenUntil === null) {
		return 0n;
	}
	const since = chainSeconds(freeze.claimsFrozenSince);
	const end = minBigInt(at, chainSeconds(freeze.claimsFrozenUntil));
	return end > since ? end - since : 0n;
}

function frozenSecondsAt(freeze: ClaimsFreezeState | null, at: bigint): bigint {
	if (freeze === null) return 0n;
	return BigInt(freeze.claimsFrozenSeconds) + elapsedFrozen(freeze, at);
}

export function unfrozenSecondsAt(
	freeze: ClaimsFreezeState | null,
	at: Date
): bigint {
	const seconds = chainSeconds(at);
	return seconds - frozenSecondsAt(freeze, seconds);
}

export function nextClaimsFreeze(
	previous: ClaimsFreezeState,
	since: Date,
	until: Date
): ClaimsFreezeState {
	return {
		claimsFrozenSince: since,
		claimsFrozenUntil: until,
		claimsFrozenSeconds: Number(frozenSecondsAt(previous, chainSeconds(since))),
	};
}

export function claimsFrozenAt(
	freeze: ClaimsFreezeState | null,
	at: Date
): boolean {
	if (
		freeze === null ||
		freeze.claimsFrozenSince === null ||
		freeze.claimsFrozenUntil === null
	) {
		return false;
	}
	return freeze.claimsFrozenSince <= at && at < freeze.claimsFrozenUntil;
}
