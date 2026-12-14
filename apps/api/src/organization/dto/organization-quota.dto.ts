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
	nonnegativeInteger,
	nullableInteger,
} from '../../common/dto/fields/number.field';
import { gpuTypeSchema } from '../../machine/enums/gpu-type.enum';
import type { OrganizationQuota } from '../entities/organization-quota.entity';

const TOTAL_CPU_QUOTA_DESCRIPTION =
	'vCPUs the organization may run at once; the larger of this and its quota tier applies, and null leaves the tier limit';

const optionalQuota = nonnegativeInteger.nullable().optional();

const organizationQuotaFields = z.strictObject({
	totalCpuQuota: optionalQuota.meta({
		description: TOTAL_CPU_QUOTA_DESCRIPTION,
	}),
	totalMemoryQuota: nonnegativeInteger,
	totalDiskQuota: nonnegativeInteger,
	totalGpuQuota: nonnegativeInteger,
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
		maxCpuPerSandbox: nullableInteger,
		maxMemoryPerSandbox: nullableInteger,
		maxDiskPerSandbox: nullableInteger,
		maxDiskPerNonEphemeralSandbox: nullableInteger,
		maxCpuPerGpuSandbox: nullableInteger,
		maxMemoryPerGpuSandbox: nullableInteger,
		maxDiskPerGpuSandbox: nullableInteger,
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
