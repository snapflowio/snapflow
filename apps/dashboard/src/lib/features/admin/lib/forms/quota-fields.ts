/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	OrganizationQuota,
	UpdateOrganizationLimits,
} from '@snapflow/api-client';
import type { OrganizationQuotaValues } from '#lib/api/admin/organizations.ts';
import type { QuantityField } from '#lib/features/admin/lib/forms/quantity-form.svelte.ts';
import type { KeysOfType } from '#lib/utils/type-utils.ts';

const TIER_BASED_CPU = 'Follows the quota tier';
const PLATFORM_DEFAULT = 'Platform default';
const REQUESTS_PER_WINDOW = 'per window';
const SECONDS = 's';

export const ORGANIZATION_LIMIT_FIELDS: readonly QuantityField<
	KeysOfType<UpdateOrganizationLimits, number>
>[] = [
	{ name: 'maxCpuPerWorkload', label: 'CPU per workload', unit: 'vCPUs' },
	{ name: 'maxMemoryPerWorkload', label: 'Memory per workload', unit: 'GiB' },
	{ name: 'maxDiskPerWorkload', label: 'Disk per workload', unit: 'GiB' },
];

export const ORGANIZATION_STORAGE_FIELDS = [
	{
		name: 'storageCapGib',
		label: 'Snapflow storage cap',
		unit: 'GiB',
		placeholder: PLATFORM_DEFAULT,
	},
] as const satisfies readonly QuantityField<keyof UpdateOrganizationLimits>[];

export const ORGANIZATION_RATE_LIMIT_FIELDS = [
	{
		name: 'authenticatedRateLimit',
		label: 'API requests',
		unit: REQUESTS_PER_WINDOW,
		placeholder: PLATFORM_DEFAULT,
	},
	{
		name: 'authenticatedRateLimitTtlSeconds',
		label: 'API request window',
		unit: SECONDS,
		placeholder: PLATFORM_DEFAULT,
	},
	{
		name: 'sandboxCreateRateLimit',
		label: 'Sandbox creations',
		unit: REQUESTS_PER_WINDOW,
		placeholder: PLATFORM_DEFAULT,
	},
	{
		name: 'sandboxCreateRateLimitTtlSeconds',
		label: 'Sandbox creation window',
		unit: SECONDS,
		placeholder: PLATFORM_DEFAULT,
	},
	{
		name: 'sandboxLifecycleRateLimit',
		label: 'Lifecycle actions',
		unit: REQUESTS_PER_WINDOW,
		placeholder: PLATFORM_DEFAULT,
	},
	{
		name: 'sandboxLifecycleRateLimitTtlSeconds',
		label: 'Lifecycle action window',
		unit: SECONDS,
		placeholder: PLATFORM_DEFAULT,
	},
] as const satisfies readonly QuantityField<keyof UpdateOrganizationLimits>[];

export const QUOTA_TOTAL_FIELDS: readonly QuantityField<
	KeysOfType<Required<OrganizationQuotaValues>, number>
>[] = [
	{ name: 'totalMemoryQuota', label: 'Total memory', unit: 'GiB' },
	{ name: 'totalDiskQuota', label: 'Total disk', unit: 'GiB' },
	{ name: 'totalGpuQuota', label: 'Total GPUs', unit: 'count' },
];

export const QUOTA_LIMIT_FIELDS = [
	{
		name: 'totalCpuQuota',
		label: 'Total CPU',
		unit: 'vCPUs',
		placeholder: TIER_BASED_CPU,
	},
	{ name: 'maxCpuPerWorkload', label: 'CPU per workload', unit: 'vCPUs' },
	{ name: 'maxMemoryPerWorkload', label: 'Memory per workload', unit: 'GiB' },
	{ name: 'maxDiskPerWorkload', label: 'Disk per workload', unit: 'GiB' },
	{
		name: 'maxDiskPerNonEphemeralWorkload',
		label: 'Disk per persistent sandbox',
		unit: 'GiB',
	},
	{
		name: 'maxCpuPerGpuWorkload',
		label: 'CPU per GPU workload',
		unit: 'vCPUs',
	},
	{
		name: 'maxMemoryPerGpuWorkload',
		label: 'Memory per GPU workload',
		unit: 'GiB',
	},
	{
		name: 'maxDiskPerGpuWorkload',
		label: 'Disk per GPU workload',
		unit: 'GiB',
	},
] as const satisfies readonly QuantityField<keyof OrganizationQuotaValues>[];

export function quotaSummary(quota: OrganizationQuota): string {
	const cpu =
		quota.totalCpuQuota === null
			? TIER_BASED_CPU.toLowerCase()
			: `${quota.totalCpuQuota} vCPUs`;
	return `${cpu} · ${quota.totalMemoryQuota} GiB memory · ${quota.totalDiskQuota} GiB disk · ${quota.totalGpuQuota} GPUs`;
}
