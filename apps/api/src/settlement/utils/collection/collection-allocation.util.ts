/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address } from 'viem';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';

export interface CollectibleCharge {
	id: string;
	priceMicroUsd: bigint;
	collectedMicroUsd: bigint;
	writtenOffMicroUsd: bigint;
}

export interface ChargeCollection {
	chargeId: string;
	amountMicroUsd: bigint;
}

export interface CollectionAllocation {
	collections: ChargeCollection[];
	unallocatedMicroUsd: bigint;
}

export interface ClaimCandidate {
	paymentChannelId: string;
	customerAddress: Address;
	unclaimedMicroUsd: bigint;
}

export interface OrderedClaim {
	timestamp: Date;
	unclaimedMicroUsd: bigint;
	claimError: string | null;
}

export interface ClaimOrder {
	urgentBefore: Date;
	minimumMicroUsd: bigint;
	deadline: (channel: OrderedClaim) => Date;
}

export interface PlannedClaim {
	paymentChannelId: string;
	amountMicroUsd: bigint;
}

export interface ClaimRoom {
	globalMicroUsd: bigint;
	customerMicroUsd: ReadonlyMap<Address, bigint>;
}

export function allocateCollected(
	charges: readonly CollectibleCharge[],
	amountMicroUsd: bigint
): CollectionAllocation {
	let remaining = amountMicroUsd;
	const collections: ChargeCollection[] = [];
	for (const charge of charges) {
		if (remaining <= 0n) break;
		const owed = maxBigInt(
			0n,
			charge.priceMicroUsd -
				charge.collectedMicroUsd -
				charge.writtenOffMicroUsd
		);
		const taken = minBigInt(owed, remaining);
		if (taken <= 0n) continue;
		collections.push({ chargeId: charge.id, amountMicroUsd: taken });
		remaining -= taken;
	}
	return { collections, unallocatedMicroUsd: remaining };
}

export function orderClaims<Channel extends OrderedClaim>(
	channels: readonly Channel[],
	{ urgentBefore, minimumMicroUsd, deadline }: ClaimOrder
): Channel[] {
	const due = (channel: Channel) => deadline(channel) <= urgentBefore;
	const claimable = channels.filter(
		(channel) => due(channel) || channel.unclaimedMicroUsd >= minimumMicroUsd
	);
	const healthy = claimable.filter(({ claimError }) => claimError === null);
	return [
		...healthy
			.filter(due)
			.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime()),
		...healthy.filter((channel) => !due(channel)),
		...claimable.filter(({ claimError }) => claimError !== null),
	];
}

export function planClaims(
	candidates: readonly ClaimCandidate[],
	room: ClaimRoom
): PlannedClaim[] {
	let globalLeft = room.globalMicroUsd;
	const customerLeft = new Map(room.customerMicroUsd);
	const claims: PlannedClaim[] = [];
	for (const candidate of candidates) {
		if (globalLeft <= 0n) break;
		const customerRoom = customerLeft.get(candidate.customerAddress) ?? 0n;
		const amountMicroUsd = minBigInt(
			candidate.unclaimedMicroUsd,
			customerRoom,
			globalLeft
		);
		if (amountMicroUsd <= 0n) continue;
		claims.push({
			paymentChannelId: candidate.paymentChannelId,
			amountMicroUsd,
		});
		globalLeft -= amountMicroUsd;
		customerLeft.set(candidate.customerAddress, customerRoom - amountMicroUsd);
	}
	return claims;
}
