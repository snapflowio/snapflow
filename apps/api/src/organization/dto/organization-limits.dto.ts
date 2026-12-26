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
	int32,
	nonnegativeInt32,
	nullableInteger,
} from '../../common/dto/fields/number.field';
import { ORGANIZATION_LIMIT_MINIMUM } from '../constants/organization-limits.constants';
import type { EffectiveOrganizationLimits } from '../types/organization-limits.types';
import { archiveAfterStoppedDays } from './fields/archive-after-stopped-days.field';

export const organizationLimitsSchema = contract(
	'OrganizationLimits',
	z.object({
		organizationId: z.uuid(),
		maxCpuPerWorkload: z.int(),
		maxMemoryPerWorkload: z.int(),
		maxDiskPerWorkload: z.int(),
		storageCapGib: nullableInteger.meta({
			description:
				'GiB of Snapflow storage the organization may keep; null keeps the platform default',
		}),
		archiveAfterStoppedDays: nullableInteger.meta({
			description:
				'Days a stopped sandbox stays on its machine before it is archived; null keeps the platform default',
		}),
		authenticatedRateLimit: nullableInteger,
		sandboxCreateRateLimit: nullableInteger,
		sandboxLifecycleRateLimit: nullableInteger,
		authenticatedRateLimitTtlSeconds: nullableInteger,
		sandboxCreateRateLimitTtlSeconds: nullableInteger,
		sandboxLifecycleRateLimitTtlSeconds: nullableInteger,
		sandboxLimitedNetworkEgress: z.boolean(),
	})
);

export type OrganizationLimitsDto = z.input<typeof organizationLimitsSchema>;

export function toOrganizationLimitsDto(
	limits: EffectiveOrganizationLimits
): OrganizationLimitsDto {
	return {
		organizationId: limits.organizationId,
		maxCpuPerWorkload: limits.maxCpuPerWorkload,
		maxMemoryPerWorkload: limits.maxMemoryPerWorkload,
		maxDiskPerWorkload: limits.maxDiskPerWorkload,
		storageCapGib: limits.storageCapGib,
		archiveAfterStoppedDays: limits.archiveAfterStoppedDays,
		authenticatedRateLimit: limits.authenticatedRateLimit,
		sandboxCreateRateLimit: limits.sandboxCreateRateLimit,
		sandboxLifecycleRateLimit: limits.sandboxLifecycleRateLimit,
		authenticatedRateLimitTtlSeconds: limits.authenticatedRateLimitTtlSeconds,
		sandboxCreateRateLimitTtlSeconds: limits.sandboxCreateRateLimitTtlSeconds,
		sandboxLifecycleRateLimitTtlSeconds:
			limits.sandboxLifecycleRateLimitTtlSeconds,
		sandboxLimitedNetworkEgress: limits.sandboxLimitedNetworkEgress,
	};
}

const inheritedOrganizationLimit = int32
	.min(ORGANIZATION_LIMIT_MINIMUM)
	.nullable()
	.optional()
	.meta({ description: 'null restores the platform default' });

export const updateOrganizationLimitsSchema = contract(
	'UpdateOrganizationLimits',
	z.strictObject({
		maxCpuPerWorkload: inheritedOrganizationLimit,
		maxMemoryPerWorkload: inheritedOrganizationLimit,
		maxDiskPerWorkload: inheritedOrganizationLimit,
		storageCapGib: nonnegativeInt32.nullable().optional().meta({
			description:
				'GiB of Snapflow storage the organization may keep; null restores the platform default',
		}),
		archiveAfterStoppedDays: archiveAfterStoppedDays
			.nullable()
			.optional()
			.meta({
				description:
					'Days a stopped sandbox stays on its machine before it is archived; 0 archives it once its stop backup completed, null restores the platform default',
			}),
		authenticatedRateLimit: inheritedOrganizationLimit,
		sandboxCreateRateLimit: inheritedOrganizationLimit,
		sandboxLifecycleRateLimit: inheritedOrganizationLimit,
		authenticatedRateLimitTtlSeconds: inheritedOrganizationLimit,
		sandboxCreateRateLimitTtlSeconds: inheritedOrganizationLimit,
		sandboxLifecycleRateLimitTtlSeconds: inheritedOrganizationLimit,
		sandboxLimitedNetworkEgress: z.boolean().nullable().optional().meta({
			description:
				'Limit network egress of new sandboxes by default; null restores the platform default',
		}),
	})
);

export type UpdateOrganizationLimitsDto = z.output<
	typeof updateOrganizationLimitsSchema
>;
