/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { INTERRUPTIBLE_PRICE } from '@snapflow/schemas/marketplace/constants/pricing.constants';
import * as z from 'zod';
import { BASIS_POINTS_SCALE } from '../../common/constants/money.constants';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { integer } from '../../common/dto/fields/number.field';
import {
	MARKETPLACE_MONEY_PRECISION,
	POSITIVE_MICRO_USD_PATTERN,
} from '../constants/marketplace.constants';
import type { MachinePriceCard } from '../entities/machine-price-card.entity';
import { machineHourMicroUsd } from '../utils/pricing/slice-pricing.util';

const RATE_DESCRIPTIONS = {
	vcpu: 'Host rate per vCPU-hour, micro-USD',
	memory: 'Host rate per GiB of memory per hour, micro-USD',
	gpu: 'Host rate per GPU-hour, micro-USD; zero on machines without GPUs',
	disk: "Host rate per GiB-month of a sandbox's disk kept on the machine, running or stopped, micro-USD",
	interruptible:
		'Share of the rates charged for interruptible sandboxes, basis points',
} as const;

const interruptibleBasisPoints = z
	.int()
	.min(INTERRUPTIBLE_PRICE.MINIMUM_BASIS_POINTS)
	.max(BASIS_POINTS_SCALE);

const rateInput = z
	.string()
	.max(MARKETPLACE_MONEY_PRECISION)
	.regex(POSITIVE_MICRO_USD_PATTERN);

export const priceCardSchema = contract(
	'PriceCard',
	z.object({
		id: z.uuid(),
		machineId: z.uuid(),
		version: z.int(),
		vcpuHourMicroUsd: z.string().meta({ description: RATE_DESCRIPTIONS.vcpu }),
		memoryGibHourMicroUsd: z
			.string()
			.meta({ description: RATE_DESCRIPTIONS.memory }),
		gpuHourMicroUsd: z.string().meta({ description: RATE_DESCRIPTIONS.gpu }),
		diskGibMonthMicroUsd: z
			.string()
			.meta({ description: RATE_DESCRIPTIONS.disk }),
		machineHourMicroUsd: z.string().meta({
			description:
				'Host price of the whole machine for an hour at these rates, micro-USD; the markup is charged on top',
		}),
		vcpu: integer('Benchmarked vCPUs the card prices'),
		memoryGib: integer('Benchmarked GiB of memory the card prices'),
		gpuCount: integer('Benchmarked GPUs the card prices'),
		interruptibleBasisPoints: interruptibleBasisPoints.meta({
			description: RATE_DESCRIPTIONS.interruptible,
		}),
		createdAt: z.iso.datetime(),
		createdBy: z.uuid().nullable(),
	})
);

export type PriceCardDto = z.input<typeof priceCardSchema>;

export function toPriceCardDto(card: MachinePriceCard): PriceCardDto {
	return {
		id: card.id,
		machineId: card.machineId,
		version: card.version,
		vcpuHourMicroUsd: card.vcpuHourMicroUsd,
		memoryGibHourMicroUsd: card.memoryGibHourMicroUsd,
		gpuHourMicroUsd: card.gpuHourMicroUsd,
		diskGibMonthMicroUsd: card.diskGibMonthMicroUsd,
		machineHourMicroUsd: machineHourMicroUsd(card).toString(),
		vcpu: card.vcpu,
		memoryGib: card.memoryGib,
		gpuCount: card.gpuCount,
		interruptibleBasisPoints: card.interruptibleBasisPoints,
		createdAt: card.createdAt.toISOString(),
		createdBy: card.createdBy,
	};
}

export const priceCardPageSchema = cursorPage('PriceCardPage', priceCardSchema);

export type PriceCardPageDto = z.input<typeof priceCardPageSchema>;

export const createPriceCardSchema = contract(
	'CreatePriceCard',
	z.strictObject({
		vcpuHourMicroUsd: rateInput.meta({ description: RATE_DESCRIPTIONS.vcpu }),
		memoryGibHourMicroUsd: rateInput.meta({
			description: RATE_DESCRIPTIONS.memory,
		}),
		gpuHourMicroUsd: rateInput.optional().meta({
			description: `${RATE_DESCRIPTIONS.gpu}; required exactly when the machine has GPUs`,
		}),
		diskGibMonthMicroUsd: rateInput.meta({
			description: RATE_DESCRIPTIONS.disk,
		}),
		interruptibleBasisPoints: interruptibleBasisPoints.optional().meta({
			description: `${RATE_DESCRIPTIONS.interruptible}; omitted keeps the current share`,
		}),
	})
);

export type CreatePriceCardDto = z.output<typeof createPriceCardSchema>;
