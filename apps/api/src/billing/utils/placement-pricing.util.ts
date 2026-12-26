/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MicroUsd } from '../../common/values/micro-usd.value';
import {
	ResourceShape,
	type ResourceShapeFields,
} from '../../common/values/resource-shape.value';
import type { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import type {
	HostRates,
	PriceCardTerms,
	PriceTerms,
	UsageRates,
} from '../../marketplace/types/pricing.types';
import {
	cpuClassCard,
	interruptibleCard,
	type PlatformFees,
	priceRates,
	runningHourlyPrice,
	usageRates,
	wholeMachineRates,
} from '../../marketplace/utils/pricing/pricing.util';

export type PlacementRates = Pick<
	PlacementPrice,
	| 'supplyVcpuHourMicroUsd'
	| 'supplyMemoryGibHourMicroUsd'
	| 'supplyGpuHourMicroUsd'
	| 'supplyDiskGibMonthMicroUsd'
	| 'priceVcpuHourMicroUsd'
	| 'priceMemoryGibHourMicroUsd'
	| 'priceGpuHourMicroUsd'
	| 'priceDiskGibMonthMicroUsd'
>;

export type PlacementRental = Pick<
	PlacementPrice,
	'wholeMachine' | 'interruptible' | 'cpuClass'
>;

type PricedColumns = PlacementRates &
	PlacementRental &
	Pick<PlacementPrice, 'cpu' | 'memoryGib' | 'diskGib' | 'gpu'>;

function rentalRates(
	card: PriceCardTerms,
	shape: ResourceShapeFields,
	rental: PlacementRental
): UsageRates {
	if (rental.wholeMachine) return wholeMachineRates(card);
	const classCard = cpuClassCard(card, rental.cpuClass);
	return usageRates(
		rental.interruptible ? interruptibleCard(classCard) : classCard,
		shape
	);
}

export function placementPriceTerms(
	card: PriceCardTerms,
	shape: ResourceShapeFields,
	fees: PlatformFees,
	rental: PlacementRental
): PriceTerms {
	const gpuCount = rental.wholeMachine ? card.gpuCount : shape.gpu;
	return {
		supply: rentalRates(card, shape, rental),
		price: rentalRates(
			{ ...card, ...priceRates(card, fees, gpuCount) },
			shape,
			rental
		),
	};
}

export function placementRates(
	card: HostRates,
	fees: PlatformFees,
	gpuCount: number
): PlacementRates {
	const price = priceRates(card, fees, gpuCount);
	return {
		supplyVcpuHourMicroUsd: card.vcpuHourMicroUsd,
		supplyMemoryGibHourMicroUsd: card.memoryGibHourMicroUsd,
		supplyGpuHourMicroUsd: card.gpuHourMicroUsd,
		supplyDiskGibMonthMicroUsd: card.diskGibMonthMicroUsd,
		priceVcpuHourMicroUsd: price.vcpuHourMicroUsd,
		priceMemoryGibHourMicroUsd: price.memoryGibHourMicroUsd,
		priceGpuHourMicroUsd: price.gpuHourMicroUsd,
		priceDiskGibMonthMicroUsd: price.diskGibMonthMicroUsd,
	};
}

export function supplyRatesOf(rates: PlacementRates): HostRates {
	return {
		vcpuHourMicroUsd: rates.supplyVcpuHourMicroUsd,
		memoryGibHourMicroUsd: rates.supplyMemoryGibHourMicroUsd,
		gpuHourMicroUsd: rates.supplyGpuHourMicroUsd,
		diskGibMonthMicroUsd: rates.supplyDiskGibMonthMicroUsd,
	};
}

export function priceRatesOf(rates: PlacementRates): HostRates {
	return {
		vcpuHourMicroUsd: rates.priceVcpuHourMicroUsd,
		memoryGibHourMicroUsd: rates.priceMemoryGibHourMicroUsd,
		gpuHourMicroUsd: rates.priceGpuHourMicroUsd,
		diskGibMonthMicroUsd: rates.priceDiskGibMonthMicroUsd,
	};
}

export function priceShape(
	placementPrice: Pick<PlacementPrice, 'cpu' | 'memoryGib' | 'diskGib' | 'gpu'>
): ResourceShape {
	return ResourceShape.fromColumns(placementPrice);
}

export function recordedPriceTerms(
	placementPrice: PricedColumns,
	card: PriceCardTerms
): PriceTerms {
	const shape = priceShape(placementPrice);
	return {
		supply: rentalRates(
			{ ...card, ...supplyRatesOf(placementPrice) },
			shape,
			placementPrice
		),
		price: rentalRates(
			{ ...card, ...priceRatesOf(placementPrice) },
			shape,
			placementPrice
		),
	};
}

export function repricedHourlyPrice(
	placementPrice: PricedColumns,
	card: PriceCardTerms,
	fees: PlatformFees
): MicroUsd {
	const shape = priceShape(placementPrice);
	return runningHourlyPrice(
		placementPriceTerms(card, shape, fees, placementPrice),
		shape
	).priceMicroUsd;
}
