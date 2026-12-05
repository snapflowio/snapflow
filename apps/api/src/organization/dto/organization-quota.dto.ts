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
import { gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import type { OrganizationQuota } from '../entities/organization-quota.entity';

const TOTAL_CPU_QUOTA_DESCRIPTION =
	'vCPUs the organization may run at once; the larger of this and its quota tier applies, and null leaves the tier limit';

const quota = z.int().nonnegative();

const optionalQuota = quota.nullable().optional();

const organizationQuotaFields = z.strictObject({
	totalCpuQuota: optionalQuota.meta({
		description: TOTAL_CPU_QUOTA_DESCRIPTION,
	}),
	totalMemoryQuota: quota,
	totalDiskQuota: quota,
	totalGpuQuota: quota,
	allowedGpuTypes: z.array(gpuTypeSchema).nullable().optional(),
	maxCpuPerSandbox: optionalQuota,
	maxMemoryPerSandbox: optionalQuota,
	maxDiskPerSandbox: optionalQuota,
	maxDiskPerNonEphemeralSandbox: optionalQuota,
	maxCpuPerGpuSandbox: optionalQuota,
	maxMemoryPerGpuSandbox: optionalQuota,
	maxDiskPerGpuSandbox: optionalQuota,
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

const nullableQuota = z.int().nullable();

export const organizationQuotaSchema = contract(
	'OrganizationQuota',
	z.object({
		organizationId: z.string(),
		totalCpuQuota: nullableQuota.meta({
			description: TOTAL_CPU_QUOTA_DESCRIPTION,
		}),
		totalMemoryQuota: z.int(),
		totalDiskQuota: z.int(),
		totalGpuQuota: z.int(),
		allowedGpuTypes: z.array(gpuTypeSchema).optional(),
		maxCpuPerSandbox: nullableQuota,
		maxMemoryPerSandbox: nullableQuota,
		maxDiskPerSandbox: nullableQuota,
		maxDiskPerNonEphemeralSandbox: nullableQuota,
		maxCpuPerGpuSandbox: nullableQuota,
		maxMemoryPerGpuSandbox: nullableQuota,
		maxDiskPerGpuSandbox: nullableQuota,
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
		maxCpuPerSandbox: quota.maxCpuPerSandbox,
		maxMemoryPerSandbox: quota.maxMemoryPerSandbox,
		maxDiskPerSandbox: quota.maxDiskPerSandbox,
		maxDiskPerNonEphemeralSandbox: quota.maxDiskPerNonEphemeralSandbox,
		maxCpuPerGpuSandbox: quota.maxCpuPerGpuSandbox,
		maxMemoryPerGpuSandbox: quota.maxMemoryPerGpuSandbox,
		maxDiskPerGpuSandbox: quota.maxDiskPerGpuSandbox,
	};
}
