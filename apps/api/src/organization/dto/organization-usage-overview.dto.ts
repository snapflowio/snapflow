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
import { nullableInteger } from '../../common/dto/fields/number.field';

export const quotaUsageOverviewSchema = contract(
	'QuotaUsageOverview',
	z.object({
		totalCpuQuota: z.int().meta({
			description:
				'vCPUs the organization may run at once: the larger of its quota tier and its custom limit',
		}),
		currentCpuUsage: z.int(),
		totalMemoryQuota: z.int(),
		currentMemoryUsage: z.int(),
		totalDiskQuota: z.int(),
		currentDiskUsage: z.int(),
		totalGpuQuota: z.int(),
		currentGpuUsage: z.int(),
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

export type QuotaUsageOverviewDto = z.input<typeof quotaUsageOverviewSchema>;

export const organizationUsageOverviewSchema = contract(
	'OrganizationUsageOverview',
	z.object({
		quotaUsage: quotaUsageOverviewSchema,
		currentSnapshotUsage: z.int(),
		currentVolumeUsage: z.int(),
		storedBytes: z.string().meta({
			description:
				'Compressed bytes the organization keeps in Snapflow storage, as a decimal string',
		}),
		storageCapBytes: z.string().meta({
			description:
				'Bytes of Snapflow storage the organization may keep, as a decimal string',
		}),
	})
);

export type OrganizationUsageOverviewDto = z.input<
	typeof organizationUsageOverviewSchema
>;
