/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addOwnerCall, type SafeCall } from '@snapflow/contracts/safe';
import { type Address, isAddressEqual } from 'viem';
import type { TeamWallet } from '../../entities/wallets/team-wallet.entity';
import type { RecoveryOwnerKind } from '../../enums/wallets/recovery-owner-kind.enum';
import { RecoveryStatus } from '../../enums/wallets/recovery-status.enum';
import type { WalletCallVerdict } from './wallet-call-policy.util';

export interface RecoveryOwner {
	address: Address;
	kind: RecoveryOwnerKind | null;
}

type WalletRecovery = Pick<
	TeamWallet,
	'recoveryStatus' | 'recoveryOwnerAddress' | 'recoveryOwnerKind'
>;

export function isRecoveryOwnerCall(
	call: SafeCall,
	safe: Address,
	recoveryOwner: Address
): boolean {
	const expected = addOwnerCall(safe, recoveryOwner);
	return (
		call.operation === expected.operation &&
		call.value === expected.value &&
		isAddressEqual(call.to, expected.to) &&
		call.data.toLowerCase() === expected.data.toLowerCase()
	);
}

export function includesAddress(
	addresses: readonly Address[],
	address: Address
): boolean {
	return addresses.some((candidate) => isAddressEqual(candidate, address));
}

function recoveryOwners(
	owners: readonly Address[],
	memberSigners: readonly Address[]
): Address[] {
	return owners.filter((owner) => !includesAddress(memberSigners, owner));
}

export function recoveryFromOwners(
	owners: readonly Address[],
	memberSigners: readonly Address[],
	known: readonly RecoveryOwner[]
): WalletRecovery {
	const others = recoveryOwners(owners, memberSigners);
	const recorded = known.find(({ address }) =>
		includesAddress(others, address)
	);
	const address = recorded?.address ?? others[0];
	if (!address) {
		return {
			recoveryStatus: RecoveryStatus.NONE,
			recoveryOwnerAddress: null,
			recoveryOwnerKind: null,
		};
	}
	return {
		recoveryStatus: RecoveryStatus.ACTIVE,
		recoveryOwnerAddress: address,
		recoveryOwnerKind: recorded?.kind ?? null,
	};
}

export function recoveryBlocks(
	verdict: WalletCallVerdict,
	owners: readonly Address[],
	memberSigners: readonly Address[]
): boolean {
	return (
		verdict.allowed &&
		verdict.outgoing &&
		recoveryOwners(owners, memberSigners).length === 0
	);
}
