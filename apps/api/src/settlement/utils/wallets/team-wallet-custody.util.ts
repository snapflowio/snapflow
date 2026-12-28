/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Address, isAddressEqual, zeroAddress } from 'viem';
import {
	CUSTODY_CHECK_FAILURE,
	type CustodyCheckFailure,
	TEAM_SAFE_FALLBACK_HANDLER,
} from '../../constants/team-wallet.constants';
import type { SafeCustodyReading } from '../../services/wallets/safe-wallet-chain.service';

const MINIMUM_THRESHOLD = 1n;

export interface CustodyFacts {
	snapflowControlled: readonly Address[];
	registeredOwners: readonly Address[];
}

function includes(addresses: readonly Address[], address: Address): boolean {
	return addresses.some((known) => isAddressEqual(known, address));
}

export function custodyFailure(
	reading: SafeCustodyReading,
	facts: CustodyFacts
): CustodyCheckFailure | null {
	if (
		reading.owners.some((owner) => includes(facts.snapflowControlled, owner))
	) {
		return CUSTODY_CHECK_FAILURE.SNAPFLOW_OWNER;
	}
	if (
		reading.owners.some((owner) => !includes(facts.registeredOwners, owner))
	) {
		return CUSTODY_CHECK_FAILURE.UNREGISTERED_OWNER;
	}
	if (reading.modules.length > 0) return CUSTODY_CHECK_FAILURE.MODULE_ENABLED;
	if (!isAddressEqual(reading.guard, zeroAddress)) {
		return CUSTODY_CHECK_FAILURE.GUARD_SET;
	}
	if (!isAddressEqual(reading.fallbackHandler, TEAM_SAFE_FALLBACK_HANDLER)) {
		return CUSTODY_CHECK_FAILURE.FALLBACK_HANDLER_CHANGED;
	}
	if (
		reading.threshold < MINIMUM_THRESHOLD ||
		reading.threshold > BigInt(reading.owners.length)
	) {
		return CUSTODY_CHECK_FAILURE.THRESHOLD_INVALID;
	}
	return null;
}
