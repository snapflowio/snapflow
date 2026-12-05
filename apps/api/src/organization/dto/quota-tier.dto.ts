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
import { FIRST_QUOTA_TIER } from '../constants/organization-quota-tier.constants';

function quantity(description: string) {
	return z.int().nonnegative().meta({ description });
}

export const quotaTierLimitsSchema = contract(
	'QuotaTierLimits',
	z.strictObject({
		totalCpu: quantity(
			'vCPUs the sandboxes of the organization may use in total'
		),
		totalMemory: quantity(
			'GiB of memory the sandboxes of the organization may use in total'
		),
		totalDisk: quantity(
			'GiB of disk the sandboxes of the organization may use in total'
		),
		totalGpu: quantity(
			'GPUs the sandboxes of the organization may use in total'
		),
		maxCpuPerSandbox: quantity('vCPUs one sandbox may use'),
		maxMemoryPerSandbox: quantity('GiB of memory one sandbox may use'),
		maxDiskPerSandbox: quantity('GiB of disk one sandbox may use'),
	})
);

export const quotaTierSchema = contract(
	'QuotaTier',
	z.strictObject({
		tier: z.int().min(FIRST_QUOTA_TIER),
		requiresVerifiedEmail: z.boolean().meta({
			description:
				'An owner of the organization must have a verified email address',
		}),
		lifetimeDepositCents: quantity(
			'Confirmed USDC deposits, cents, the organization made in total'
		),
		trailingDepositCents: quantity(
			'Confirmed USDC deposits, cents, the organization made in the trailing window; 0 needs none'
		),
		limits: quotaTierLimitsSchema,
	})
);
