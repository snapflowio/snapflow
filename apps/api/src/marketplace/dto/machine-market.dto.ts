/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { integer } from '../../common/dto/fields/number.field';
import type { priceClassRatePercentiles } from '../queries/price-class-market.query';

type RatePercentileRow = NonNullable<
	Awaited<ReturnType<typeof priceClassRatePercentiles>>
>;

const ratePercentilesSchema = contract(
	'RatePercentiles',
	z.object({
		low: z.string().meta({ description: '10th percentile ask, micro-USD' }),
		median: z.string().meta({ description: 'Median ask, micro-USD' }),
		high: z.string().meta({ description: '90th percentile ask, micro-USD' }),
	})
);

type RatePercentilesDto = z.input<typeof ratePercentilesSchema>;

function toRatePercentilesDto(
	values: string[] | null
): RatePercentilesDto | null {
	const [low, median, high] = values ?? [];
	return low && median && high ? { low, median, high } : null;
}

const machineMarketRatesSchema = contract(
	'MachineMarketRates',
	z.object({
		vcpuHourMicroUsd: ratePercentilesSchema.nullable(),
		memoryGibHourMicroUsd: ratePercentilesSchema.nullable(),
		gpuHourMicroUsd: ratePercentilesSchema.nullable(),
		diskGibMonthMicroUsd: ratePercentilesSchema.nullable(),
	})
);

type MachineMarketRatesDto = z.input<typeof machineMarketRatesSchema>;

export function toMachineMarketRatesDto(
	row: RatePercentileRow | null
): MachineMarketRatesDto {
	return {
		vcpuHourMicroUsd: toRatePercentilesDto(row?.vcpuHourMicroUsd ?? null),
		memoryGibHourMicroUsd: toRatePercentilesDto(
			row?.memoryGibHourMicroUsd ?? null
		),
		gpuHourMicroUsd: toRatePercentilesDto(row?.gpuHourMicroUsd ?? null),
		diskGibMonthMicroUsd: toRatePercentilesDto(
			row?.diskGibMonthMicroUsd ?? null
		),
	};
}

export const machineMarketSchema = contract(
	'MachineMarket',
	z.object({
		priceClass: z
			.string()
			.meta({ description: 'Price class the machine is compared within' }),
		comparableListings: integer(
			'Public listings in the class with a price, not counting this machine'
		),
		fillBasisPoints: integer(
			"Share of the class's capacity rented right now, basis points"
		),
		markupBasisPoints: integer(
			"Snapflow's markup on the host's rates that customers pay, basis points"
		),
		rates: machineMarketRatesSchema.meta({
			description:
				"What comparable listings ask for each rate; facts, not Snapflow's recommendation",
		}),
	})
);

export type MachineMarketDto = z.input<typeof machineMarketSchema>;
