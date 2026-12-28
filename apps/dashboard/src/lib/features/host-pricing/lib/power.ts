/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	formatBasisPointsPercent,
	MAXIMUM_PERCENT_BASIS_POINTS,
	parseWholeNumber,
} from '#lib/utils/format.ts';
import { formatMicroUsd, usdInputToMicroUsd } from '#lib/utils/usd.ts';
import { ceilDivide, type HostRates } from './host-rates.ts';
import { hostRateFields } from './rate-fields.ts';

const WATTS_PER_KILOWATT = 1000n;
const WATTS_LIMITS = { minimum: 1, maximum: 100_000 } as const;

export interface PowerInputs {
	watts: string;
	kilowattHourPrice: string;
}

export const EMPTY_POWER_INPUTS: PowerInputs = {
	watts: '',
	kilowattHourPrice: '',
};

export const WATTS_ERROR = `Use a whole number from ${WATTS_LIMITS.minimum} to ${WATTS_LIMITS.maximum}.`;

export interface PowerProfit {
	costHourMicroUsd: bigint;
	profitHourMicroUsd: bigint;
	breakEvenBasisPoints: number;
	breakEvenRates: HostRates;
}

function parseWatts(text: string): number | null {
	return parseWholeNumber(text, WATTS_LIMITS.minimum, WATTS_LIMITS.maximum);
}

export function wattsError(text: string): string | null {
	return text.trim() === '' || parseWatts(text) !== null ? null : WATTS_ERROR;
}

export function powerCostHourMicroUsd(inputs: PowerInputs): bigint | null {
	const watts = parseWatts(inputs.watts);
	const kilowattHourMicroUsd = usdInputToMicroUsd(inputs.kilowattHourPrice);
	return watts === null || kilowattHourMicroUsd === null
		? null
		: ceilDivide(
				BigInt(watts) * BigInt(kilowattHourMicroUsd),
				WATTS_PER_KILOWATT
			);
}

export function powerProfit(
	costHourMicroUsd: bigint,
	earnedHourMicroUsd: bigint,
	rates: HostRates
): PowerProfit {
	const breakEven = (amount: bigint): bigint =>
		ceilDivide(amount * costHourMicroUsd, earnedHourMicroUsd);
	const breakEvenRate = (rate: string): string =>
		breakEven(BigInt(rate)).toString();
	return {
		costHourMicroUsd,
		profitHourMicroUsd: earnedHourMicroUsd - costHourMicroUsd,
		breakEvenBasisPoints: Number(
			breakEven(BigInt(MAXIMUM_PERCENT_BASIS_POINTS))
		),
		breakEvenRates: {
			...rates,
			vcpuHourMicroUsd: breakEvenRate(rates.vcpuHourMicroUsd),
			memoryGibHourMicroUsd: breakEvenRate(rates.memoryGibHourMicroUsd),
			gpuHourMicroUsd: breakEvenRate(rates.gpuHourMicroUsd),
		},
	};
}

export function breakEvenShareLabel({
	breakEvenBasisPoints,
}: PowerProfit): string {
	return breakEvenBasisPoints > MAXIMUM_PERCENT_BASIS_POINTS
		? 'Not at these rates'
		: `${formatBasisPointsPercent(breakEvenBasisPoints)} rented`;
}

export function breakEvenRatesLabel(
	{ breakEvenRates }: PowerProfit,
	hasGpus: boolean
): string {
	return hostRateFields(hasGpus)
		.filter(({ key }) => key !== 'diskGibMonthMicroUsd')
		.map(({ key, unit }) => `${formatMicroUsd(breakEvenRates[key])}/${unit}`)
		.join(' · ');
}
