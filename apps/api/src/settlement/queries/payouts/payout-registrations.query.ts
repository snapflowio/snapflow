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
import type { Address } from 'viem';
import { HostPayoutRegistration } from '../../entities/payouts/host-payout-registration.entity';
import { HostPayoutRegistrationStatus } from '../../enums/payouts/host-payout-registration-status.enum';
import type { EscrowIdentity } from '../../types/escrow.types';

const OPEN_STATUSES = [
	HostPayoutRegistrationStatus.QUEUED,
	HostPayoutRegistrationStatus.SENT,
];

export async function registeringHosts(
	manager: EntityManager,
	escrow: EscrowIdentity,
	hostAddresses: readonly Address[]
): Promise<Set<Address>> {
	if (hostAddresses.length === 0) return new Set();
	const open = await manager.find(
		HostPayoutRegistration,
		{
			...escrow,
			hostAddress: { $in: [...hostAddresses] },
			status: { $in: OPEN_STATUSES },
		},
		{ fields: ['hostAddress'] }
	);
	return new Set(open.map(({ hostAddress }) => hostAddress));
}

export function latestPayoutRegistration(
	manager: EntityManager,
	escrow: EscrowIdentity,
	hostAddress: Address
): Promise<HostPayoutRegistration | null> {
	return manager.findOne(
		HostPayoutRegistration,
		{ ...escrow, hostAddress },
		{ orderBy: { createdAt: QueryOrder.DESC } }
	);
}
