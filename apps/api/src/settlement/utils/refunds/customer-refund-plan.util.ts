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

export interface RefundableCharge {
	id: string;
	hostAddress: Address | null;
	hostOrganizationId: string | null;
	supplyCostMicroUsd: bigint;
	collectedMicroUsd: bigint;
	postedMicroUsd: bigint;
	refundedMicroUsd: bigint;
	reclaimedMicroUsd: bigint;
}

export interface HostRefundShare {
	supplyReleasedMicroUsd: bigint;
	reclaimedMicroUsd: bigint;
}

export interface RefundLinePlan extends HostRefundShare {
	chargeId: string;
	hostAddress: Address | null;
	hostOrganizationId: string | null;
	amountMicroUsd: bigint;
}

export interface RefundPlan {
	lines: RefundLinePlan[];
	hostMicroUsd: bigint;
	marginMicroUsd: bigint;
}

export interface MeteredOvercollection {
	customerMicroUsd: bigint;
	hostMicroUsd: bigint;
	overPostedMicroUsd: bigint;
	supplyCostMicroUsd: bigint;
}

const NO_HOST_SHARE: HostRefundShare = {
	supplyReleasedMicroUsd: 0n,
	reclaimedMicroUsd: 0n,
};

export function refundableMicroUsd(
	charge: Pick<RefundableCharge, 'collectedMicroUsd' | 'refundedMicroUsd'>
): bigint {
	return maxBigInt(0n, charge.collectedMicroUsd - charge.refundedMicroUsd);
}

export function hostRefundShare(
	charge: RefundableCharge,
	refundedMicroUsd: bigint
): HostRefundShare {
	if (charge.hostAddress === null || charge.hostOrganizationId === null) {
		return NO_HOST_SHARE;
	}
	const share = minBigInt(
		refundedMicroUsd,
		maxBigInt(0n, charge.supplyCostMicroUsd - charge.reclaimedMicroUsd)
	);
	const reclaimedMicroUsd = minBigInt(
		share,
		maxBigInt(0n, charge.postedMicroUsd - charge.reclaimedMicroUsd)
	);
	return {
		supplyReleasedMicroUsd: share - reclaimedMicroUsd,
		reclaimedMicroUsd,
	};
}

export function planRefund(
	charges: readonly RefundableCharge[],
	amountMicroUsd: bigint,
	hostFunded: boolean
): RefundPlan {
	let left = amountMicroUsd;
	const lines: RefundLinePlan[] = [];
	for (const charge of charges) {
		if (left <= 0n) break;
		const refunded = minBigInt(refundableMicroUsd(charge), left);
		if (refunded <= 0n) continue;
		left -= refunded;
		lines.push({
			chargeId: charge.id,
			hostAddress: charge.hostAddress,
			hostOrganizationId: charge.hostOrganizationId,
			amountMicroUsd: refunded,
			...(hostFunded ? hostRefundShare(charge, refunded) : NO_HOST_SHARE),
		});
	}
	const hostMicroUsd = lines.reduce(
		(total, line) =>
			total + line.supplyReleasedMicroUsd + line.reclaimedMicroUsd,
		0n
	);
	return {
		lines,
		hostMicroUsd,
		marginMicroUsd: amountMicroUsd - hostMicroUsd,
	};
}

export function meteredOvercollection(
	charge: Pick<
		RefundableCharge,
		| 'collectedMicroUsd'
		| 'postedMicroUsd'
		| 'refundedMicroUsd'
		| 'reclaimedMicroUsd'
	> & { supplyReleasedMicroUsd: bigint },
	metered: { priceMicroUsd: bigint; supplyCostMicroUsd: bigint }
): MeteredOvercollection {
	const customerMicroUsd = minBigInt(
		maxBigInt(0n, charge.collectedMicroUsd - metered.priceMicroUsd),
		refundableMicroUsd(charge)
	);
	const earned = maxBigInt(
		0n,
		minBigInt(metered.supplyCostMicroUsd, metered.priceMicroUsd) -
			charge.supplyReleasedMicroUsd
	);
	const overPostedMicroUsd = minBigInt(
		maxBigInt(0n, charge.postedMicroUsd - earned),
		maxBigInt(0n, charge.postedMicroUsd - charge.reclaimedMicroUsd)
	);
	return {
		customerMicroUsd,
		hostMicroUsd: minBigInt(overPostedMicroUsd, customerMicroUsd),
		overPostedMicroUsd,
		supplyCostMicroUsd: maxBigInt(earned, charge.postedMicroUsd),
	};
}

export function marginCovers(
	amountMicroUsd: bigint,
	recoveredLockedMicroUsd: bigint,
	spendableMarginMicroUsd: bigint
): boolean {
	return amountMicroUsd - recoveredLockedMicroUsd <= spendableMarginMicroUsd;
}
