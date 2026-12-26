/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { SHARED_VCPUS_PER_GUARANTEED_VCPU } from '@snapflow/schemas/marketplace/constants/pricing.constants';
import { BASIS_POINTS_DENOMINATOR } from '../../../common/constants/money.constants';
import {
	ceilDivide,
	decimalScale,
	minBigInt,
} from '../../../common/utils/fixed-point.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { ResourceShapeFields } from '../../../common/values/resource-shape.value';
import { CpuClass } from '../../../machine/enums/cpu-class.enum';
import type { Settings } from '../../../settings/entities/settings.entity';
import { USAGE_RESOURCE_SCALE } from '../../../usage/constants/usage-accounting.constants';
import {
	quantitiesFor,
	shapeUnits,
} from '../../../usage/utils/usage-quantities.util';
import { HOURS_PER_BILLING_MONTH } from '../../constants/pricing.constants';
import type {
	HostRates,
	LinePrice,
	PriceCardTerms,
	PriceTerms,
	UsageQuantities,
	UsageRates,
} from '../../types/pricing.types';
import { sliceHourMicroUsd, wholeMachineShape } from './slice-pricing.util';

const RESOURCE_FACTOR = decimalScale(USAGE_RESOURCE_SCALE);
const ONE_HOUR_MILLIS = BigInt(MILLISECONDS_PER_HOUR);
const PRICE_DENOMINATOR =
	RESOURCE_FACTOR * ONE_HOUR_MILLIS * HOURS_PER_BILLING_MONTH;

const ZERO_RATES: Readonly<UsageRates> = {
	hourMicroUsd: 0n,
	diskGibMonthMicroUsd: 0n,
};

export type PlatformFees = Pick<
	Settings,
	'platformFeeBasisPoints' | 'gpuPlatformFeeBasisPoints'
>;

export function platformFeeBasisPointsFor(
	fees: PlatformFees,
	gpuCount: number
): number {
	return gpuCount > 0
		? fees.gpuPlatformFeeBasisPoints
		: fees.platformFeeBasisPoints;
}

export function priceFromSupply(
	supplyMicroUsd: bigint,
	platformFeeBasisPoints: number
): bigint {
	return ceilDivide(
		supplyMicroUsd *
			(BASIS_POINTS_DENOMINATOR + BigInt(platformFeeBasisPoints)),
		BASIS_POINTS_DENOMINATOR
	);
}

export function priceRates(
	supply: HostRates,
	fees: PlatformFees,
	gpuCount: number
): HostRates {
	const platformFeeBasisPoints = platformFeeBasisPointsFor(fees, gpuCount);
	const price = (rate: string) =>
		priceFromSupply(BigInt(rate), platformFeeBasisPoints).toString();
	return {
		vcpuHourMicroUsd: price(supply.vcpuHourMicroUsd),
		memoryGibHourMicroUsd: price(supply.memoryGibHourMicroUsd),
		gpuHourMicroUsd: price(supply.gpuHourMicroUsd),
		diskGibMonthMicroUsd: price(supply.diskGibMonthMicroUsd),
	};
}

export function usageRates(
	card: PriceCardTerms,
	shape: ResourceShapeFields
): UsageRates {
	return {
		hourMicroUsd: sliceHourMicroUsd(card, shape),
		diskGibMonthMicroUsd: BigInt(card.diskGibMonthMicroUsd),
	};
}

function interruptibleRate(rate: string, shareBasisPoints: number): string {
	return (
		(BigInt(rate) * BigInt(shareBasisPoints)) /
		BASIS_POINTS_DENOMINATOR
	).toString();
}

export function interruptibleCard(card: PriceCardTerms): PriceCardTerms {
	const share = card.interruptibleBasisPoints;
	return {
		...card,
		vcpuHourMicroUsd: interruptibleRate(card.vcpuHourMicroUsd, share),
		memoryGibHourMicroUsd: interruptibleRate(card.memoryGibHourMicroUsd, share),
		gpuHourMicroUsd: interruptibleRate(card.gpuHourMicroUsd, share),
	};
}

export function cpuClassCard(
	card: PriceCardTerms,
	cpuClass: CpuClass
): PriceCardTerms {
	if (cpuClass === CpuClass.DEDICATED) return card;
	return {
		...card,
		vcpuHourMicroUsd: (
			BigInt(card.vcpuHourMicroUsd) / BigInt(SHARED_VCPUS_PER_GUARANTEED_VCPU)
		).toString(),
	};
}

export function cardPriceTerms(
	card: PriceCardTerms,
	shape: ResourceShapeFields,
	fees: PlatformFees
): PriceTerms {
	return {
		supply: usageRates(card, shape),
		price: usageRates({ ...card, ...priceRates(card, fees, shape.gpu) }, shape),
	};
}

export function wholeMachineRates(card: PriceCardTerms): UsageRates {
	return usageRates(card, wholeMachineShape(card, 0));
}

export const NO_PRICE_TERMS: Readonly<PriceTerms> = {
	supply: ZERO_RATES,
	price: ZERO_RATES,
};

export function usageQuantities(
	shape: ResourceShapeFields,
	runningMillis: bigint,
	stoppedMillis: bigint
): UsageQuantities {
	return quantitiesFor(shapeUnits(shape), runningMillis, stoppedMillis);
}

export function minimumQuantities(
	intended: UsageQuantities,
	attested: UsageQuantities
): UsageQuantities {
	return {
		runningMillis: minBigInt(intended.runningMillis, attested.runningMillis),
		vcpuMillis: minBigInt(intended.vcpuMillis, attested.vcpuMillis),
		memoryGibMillis: minBigInt(
			intended.memoryGibMillis,
			attested.memoryGibMillis
		),
		gpuMillis: minBigInt(intended.gpuMillis, attested.gpuMillis),
		runningDiskGibMillis: minBigInt(
			intended.runningDiskGibMillis,
			attested.runningDiskGibMillis
		),
		stoppedDiskGibMillis: minBigInt(
			intended.stoppedDiskGibMillis,
			attested.stoppedDiskGibMillis
		),
	};
}

function rateUsage(rates: UsageRates, quantities: UsageQuantities): MicroUsd {
	return MicroUsd.of(
		ceilDivide(
			rates.hourMicroUsd * quantities.runningMillis * HOURS_PER_BILLING_MONTH +
				rates.diskGibMonthMicroUsd *
					(quantities.runningDiskGibMillis + quantities.stoppedDiskGibMillis),
			PRICE_DENOMINATOR
		)
	);
}

export function priceUsage(
	terms: PriceTerms,
	quantities: UsageQuantities
): LinePrice {
	return {
		priceMicroUsd: rateUsage(terms.price, quantities),
		supplyCostMicroUsd: rateUsage(terms.supply, quantities),
	};
}

export function runningHourlyPrice(
	terms: PriceTerms,
	shape: ResourceShapeFields
): LinePrice {
	return priceUsage(terms, usageQuantities(shape, ONE_HOUR_MILLIS, 0n));
}

export function stoppedHourlyPrice(
	terms: PriceTerms,
	shape: ResourceShapeFields
): LinePrice {
	return priceUsage(terms, usageQuantities(shape, 0n, ONE_HOUR_MILLIS));
}
