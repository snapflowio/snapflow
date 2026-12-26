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
import type {
	PlannedAllocation,
	PlannedOffset,
	PlannedPostingItem,
} from '../../types/earnings.types';

export interface PostableCharge {
	id: string;
	hostAddress: Address;
	hostOrganizationId: string;
	machineId: string;
	supplyCostMicroUsd: bigint;
	collectedMicroUsd: bigint;
	supplyReleasedMicroUsd: bigint;
	postedMicroUsd: bigint;
}

export interface OpenOffset {
	id: string;
	hostOrganizationId: string;
	remainingMicroUsd: bigint;
}

export interface EarningsPlan {
	items: PlannedPostingItem[];
	offsetOnly: PlannedPostingItem[];
	totalMicroUsd: bigint;
}

interface HostGroup {
	hostAddress: Address;
	hostOrganizationId: string;
	machineId: string;
	charges: PostableCharge[];
}

export function postableMicroUsd(
	charge: Pick<
		PostableCharge,
		| 'supplyCostMicroUsd'
		| 'collectedMicroUsd'
		| 'supplyReleasedMicroUsd'
		| 'postedMicroUsd'
	>
): bigint {
	return maxBigInt(
		0n,
		minBigInt(
			charge.supplyCostMicroUsd,
			charge.collectedMicroUsd - charge.supplyReleasedMicroUsd
		) - charge.postedMicroUsd
	);
}

export function hostClaimMicroUsd(charge: {
	priceMicroUsd: bigint;
	supplyCostMicroUsd: bigint;
	writtenOffMicroUsd: bigint;
	supplyReleasedMicroUsd: bigint;
}): bigint {
	return minBigInt(
		charge.supplyCostMicroUsd,
		maxBigInt(0n, charge.priceMicroUsd) -
			charge.writtenOffMicroUsd -
			charge.supplyReleasedMicroUsd
	);
}

function groupByHost(charges: readonly PostableCharge[]): HostGroup[] {
	const groups = new Map<Address, HostGroup>();
	for (const charge of charges) {
		const group = groups.get(charge.hostAddress) ?? {
			hostAddress: charge.hostAddress,
			hostOrganizationId: charge.hostOrganizationId,
			machineId: charge.machineId,
			charges: [],
		};
		group.charges.push(charge);
		groups.set(charge.hostAddress, group);
	}
	return [...groups.values()];
}

function allocate(
	charges: readonly PostableCharge[],
	limit: bigint
): PlannedAllocation[] {
	let left = limit;
	const allocations: PlannedAllocation[] = [];
	for (const charge of charges) {
		if (left <= 0n) break;
		const amount = minBigInt(postableMicroUsd(charge), left);
		if (amount <= 0n) continue;
		allocations.push({
			chargeId: charge.id,
			amountMicroUsd: amount.toString(),
		});
		left -= amount;
	}
	return allocations;
}

function consumeOffsets(
	offsets: OpenOffset[],
	amount: bigint
): PlannedOffset[] {
	let left = amount;
	const consumed: PlannedOffset[] = [];
	for (const offset of offsets) {
		if (left <= 0n) break;
		const taken = minBigInt(offset.remainingMicroUsd, left);
		if (taken <= 0n) continue;
		offset.remainingMicroUsd -= taken;
		left -= taken;
		consumed.push({
			hostOffsetId: offset.id,
			amountMicroUsd: taken.toString(),
		});
	}
	return consumed;
}

export function planEarnings(
	charges: readonly PostableCharge[],
	openOffsets: readonly OpenOffset[],
	roomMicroUsd: bigint
): EarningsPlan {
	const offsets = openOffsets.map((offset) => ({ ...offset }));
	let roomLeft = maxBigInt(0n, roomMicroUsd);
	const items: PlannedPostingItem[] = [];
	const offsetOnly: PlannedPostingItem[] = [];
	for (const group of groupByHost(charges)) {
		const hostOffsets = offsets.filter(
			({ hostOrganizationId }) =>
				hostOrganizationId === group.hostOrganizationId
		);
		const offsetAvailable = hostOffsets.reduce(
			(total, { remainingMicroUsd }) => total + remainingMicroUsd,
			0n
		);
		const allocations = allocate(group.charges, offsetAvailable + roomLeft);
		const gross = allocations.reduce(
			(total, { amountMicroUsd }) => total + BigInt(amountMicroUsd),
			0n
		);
		if (gross === 0n) continue;
		const consumed = consumeOffsets(
			hostOffsets,
			minBigInt(gross, offsetAvailable)
		);
		const netted = consumed.reduce(
			(total, { amountMicroUsd }) => total + BigInt(amountMicroUsd),
			0n
		);
		const amount = gross - netted;
		const item: PlannedPostingItem = {
			hostAddress: group.hostAddress,
			hostOrganizationId: group.hostOrganizationId,
			machineId: group.machineId,
			amountMicroUsd: amount.toString(),
			allocations,
			offsets: consumed,
		};
		if (amount === 0n) {
			offsetOnly.push(item);
			continue;
		}
		items.push(item);
		roomLeft -= amount;
	}
	return {
		items,
		offsetOnly,
		totalMicroUsd: items.reduce(
			(total, { amountMicroUsd }) => total + BigInt(amountMicroUsd),
			0n
		),
	};
}

export function chunkItems<T>(items: readonly T[], size: number): T[][] {
	const chunks: T[][] = [];
	for (let start = 0; start < items.length; start += size) {
		chunks.push(items.slice(start, start + size));
	}
	return chunks;
}
