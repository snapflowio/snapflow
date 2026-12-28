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
import {
	nonnegativeInt32,
	quantity,
} from '../../common/dto/fields/number.field';
import { FIRST_QUOTA_TIER } from '../constants/organization-quota-tier.constants';

export const quotaTierLimitsSchema = contract(
	'QuotaTierLimits',
	z.strictObject({
		totalCpu: nonnegativeInt32.meta({
			description: 'vCPUs the sandboxes of the organization may use in total',
		}),
		totalMemory: nonnegativeInt32.meta({
			description:
				'GiB of memory the sandboxes of the organization may use in total',
		}),
		totalDisk: nonnegativeInt32.meta({
			description:
				'GiB of disk the sandboxes of the organization may use in total',
		}),
		totalGpu: nonnegativeInt32.meta({
			description: 'GPUs the sandboxes of the organization may use in total',
		}),
		maxCpuPerWorkload: nonnegativeInt32.meta({
			description: 'vCPUs one sandbox may use',
		}),
		maxMemoryPerWorkload: nonnegativeInt32.meta({
			description: 'GiB of memory one sandbox may use',
		}),
		maxDiskPerWorkload: nonnegativeInt32.meta({
			description: 'GiB of disk one sandbox may use',
		}),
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
