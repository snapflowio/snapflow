/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
	IsBoolean,
	IsDefined,
	IsInt,
	Min,
	ValidateNested,
} from 'class-validator';
import { FIRST_QUOTA_TIER } from '../constants/organization-quota-tier.constants';
import type { QuotaTier, QuotaTierLimits } from '../types/quota-tier.types';

const MINIMUM_QUANTITY = 0;

function Quantity(description: string) {
	return applyDecorators(
		ApiProperty({ description, minimum: MINIMUM_QUANTITY }),
		IsInt(),
		Min(MINIMUM_QUANTITY)
	);
}

@ApiSchema({ name: 'QuotaTierLimits' })
export class QuotaTierLimitsDto implements QuotaTierLimits {
	@Quantity('vCPUs the sandboxes of the organization may use in total')
	totalCpu: number;

	@Quantity('GiB of memory the sandboxes of the organization may use in total')
	totalMemory: number;

	@Quantity('GiB of disk the sandboxes of the organization may use in total')
	totalDisk: number;

	@Quantity('GPUs the sandboxes of the organization may use in total')
	totalGpu: number;

	@Quantity('vCPUs one sandbox may use')
	maxCpuPerSandbox: number;

	@Quantity('GiB of memory one sandbox may use')
	maxMemoryPerSandbox: number;

	@Quantity('GiB of disk one sandbox may use')
	maxDiskPerSandbox: number;
}

@ApiSchema({ name: 'QuotaTier' })
export class QuotaTierDto implements QuotaTier {
	@ApiProperty({ minimum: FIRST_QUOTA_TIER })
	@IsInt()
	@Min(FIRST_QUOTA_TIER)
	tier: number;

	@ApiProperty({
		description:
			'An owner of the organization must have a verified email address',
	})
	@IsBoolean()
	requiresVerifiedEmail: boolean;

	@Quantity('Confirmed USDC deposits, cents, the organization made in total')
	lifetimeDepositCents: number;

	@Quantity(
		'Confirmed USDC deposits, cents, the organization made in the trailing window; 0 needs none'
	)
	trailingDepositCents: number;

	@ApiProperty({ type: QuotaTierLimitsDto })
	@IsDefined()
	@ValidateNested()
	@Type(() => QuotaTierLimitsDto)
	limits: QuotaTierLimitsDto;
}
