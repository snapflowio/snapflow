/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import * as z from 'zod';
import {
	nonnegativeInt32,
	nullableInteger,
} from '../../common/dto/fields/number.field';
import type { OrganizationQuota } from '../entities/organization-quota.entity';

const TOTAL_CPU_QUOTA_DESCRIPTION =
	'vCPUs the organization may run at once; the larger of this and its quota tier applies, and null leaves the tier limit';

const optionalQuota = nonnegativeInt32.nullable().optional();

const organizationQuotaFields = z.strictObject({
	totalCpuQuota: optionalQuota.meta({
		description: TOTAL_CPU_QUOTA_DESCRIPTION,
	}),
	totalMemoryQuota: nonnegativeInt32,
	totalDiskQuota: nonnegativeInt32,
	totalGpuQuota: nonnegativeInt32,
	allowedGpuTypes: z.array(gpuTypeSchema).nullable().optional(),
	maxCpuPerWorkload: optionalQuota,
	maxMemoryPerWorkload: optionalQuota,
	maxDiskPerWorkload: optionalQuota,
	maxDiskPerNonEphemeralWorkload: optionalQuota,
	maxCpuPerGpuWorkload: optionalQuota,
	maxMemoryPerGpuWorkload: optionalQuota,
	maxDiskPerGpuWorkload: optionalQuota,
});

export const createOrganizationQuotaSchema = contract(
	'CreateOrganizationQuota',
	organizationQuotaFields
);

export type CreateOrganizationQuotaDto = z.output<
	typeof createOrganizationQuotaSchema
>;

export const updateOrganizationQuotaSchema = contract(
	'UpdateOrganizationQuota',
	organizationQuotaFields.partial()
);

export type UpdateOrganizationQuotaDto = z.output<
	typeof updateOrganizationQuotaSchema
>;

export const organizationQuotaSchema = contract(
	'OrganizationQuota',
	z.object({
		organizationId: z.string(),
		totalCpuQuota: nullableInteger.meta({
			description: TOTAL_CPU_QUOTA_DESCRIPTION,
		}),
		totalMemoryQuota: z.int(),
		totalDiskQuota: z.int(),
		totalGpuQuota: z.int(),
		allowedGpuTypes: z.array(gpuTypeSchema).optional(),
		maxCpuPerWorkload: nullableInteger,
		maxMemoryPerWorkload: nullableInteger,
		maxDiskPerWorkload: nullableInteger,
		maxDiskPerNonEphemeralWorkload: nullableInteger,
		maxCpuPerGpuWorkload: nullableInteger,
		maxMemoryPerGpuWorkload: nullableInteger,
		maxDiskPerGpuWorkload: nullableInteger,
	})
);

export type OrganizationQuotaDto = z.input<typeof organizationQuotaSchema>;

export function toOrganizationQuotaDto(
	quota: OrganizationQuota
): OrganizationQuotaDto {
	return {
		organizationId: quota.organizationId,
		totalCpuQuota: quota.totalCpuQuota,
		totalMemoryQuota: quota.totalMemoryQuota,
		totalDiskQuota: quota.totalDiskQuota,
		totalGpuQuota: quota.totalGpuQuota,
		allowedGpuTypes: quota.allowedGpuTypes ?? undefined,
		maxCpuPerWorkload: quota.maxCpuPerWorkload,
		maxMemoryPerWorkload: quota.maxMemoryPerWorkload,
		maxDiskPerWorkload: quota.maxDiskPerWorkload,
		maxDiskPerNonEphemeralWorkload: quota.maxDiskPerNonEphemeralWorkload,
		maxCpuPerGpuWorkload: quota.maxCpuPerGpuWorkload,
		maxMemoryPerGpuWorkload: quota.maxMemoryPerGpuWorkload,
		maxDiskPerGpuWorkload: quota.maxDiskPerGpuWorkload,
	};
}
