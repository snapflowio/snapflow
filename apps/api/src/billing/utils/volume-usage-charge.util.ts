/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachinePriceCard } from '../../marketplace/entities/machine-price-card.entity';
import type {
	LinePrice,
	PriceTerms,
	UsageQuantities,
} from '../../marketplace/types/pricing.types';
import {
	priceFromSupply,
	priceUsage,
} from '../../marketplace/utils/pricing/pricing.util';
import type { VolumeUsagePeriod } from '../../usage/entities/volume-usage-period.entity';
import {
	type AllocationUnits,
	quantitiesFor,
	shapeUnits,
} from '../../usage/utils/usage-quantities.util';

export interface VolumeUsageCharge {
	durationMillis: bigint;
	allocation: AllocationUnits;
	quantities: UsageQuantities;
	price: LinePrice;
}

export type VolumeRates = Pick<
	VolumeUsagePeriod,
	'supplyDiskGibMonthMicroUsd' | 'priceDiskGibMonthMicroUsd'
>;

export function volumeRates(
	card: Pick<MachinePriceCard, 'diskGibMonthMicroUsd'>,
	platformFeeBasisPoints: number
): VolumeRates {
	return {
		supplyDiskGibMonthMicroUsd: card.diskGibMonthMicroUsd,
		priceDiskGibMonthMicroUsd: priceFromSupply(
			BigInt(card.diskGibMonthMicroUsd),
			platformFeeBasisPoints
		).toString(),
	};
}

export function volumePriceTerms(rates: VolumeRates): PriceTerms {
	return {
		supply: {
			hourMicroUsd: 0n,
			diskGibMonthMicroUsd: BigInt(rates.supplyDiskGibMonthMicroUsd),
		},
		price: {
			hourMicroUsd: 0n,
			diskGibMonthMicroUsd: BigInt(rates.priceDiskGibMonthMicroUsd),
		},
	};
}

function volumeUnits(sizeGiB: number): AllocationUnits {
	return shapeUnits({ cpu: 0, memoryGiB: 0, gpu: 0, diskGiB: sizeGiB });
}

export function volumeQuantities(
	sizeGiB: number,
	durationMillis: bigint
): UsageQuantities {
	return quantitiesFor(volumeUnits(sizeGiB), 0n, durationMillis);
}

export function volumeUsageCharge(
	terms: PriceTerms,
	sizeGiB: number,
	durationMillis: bigint
): VolumeUsageCharge {
	const quantities = volumeQuantities(sizeGiB, durationMillis);
	return {
		durationMillis,
		allocation: volumeUnits(sizeGiB),
		quantities,
		price: priceUsage(terms, quantities),
	};
}
