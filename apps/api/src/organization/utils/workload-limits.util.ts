/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { OrganizationQuotaDto } from '../dto/organization-quota.dto';
import type { EffectiveOrganizationLimits } from '../types/organization-limits.types';

export function getEffectivePerWorkloadLimits(
	organizationLimits: Pick<
		EffectiveOrganizationLimits,
		'maxCpuPerWorkload' | 'maxMemoryPerWorkload' | 'maxDiskPerWorkload'
	>,
	quota: OrganizationQuotaDto | null | undefined,
	gpuEnabled: boolean
): {
	maxCpuPerWorkload: number;
	maxMemoryPerWorkload: number;
	maxDiskPerWorkload: number;
	maxDiskPerNonEphemeralWorkload: number | null;
} {
	if (gpuEnabled) {
		return {
			maxCpuPerWorkload:
				quota?.maxCpuPerGpuWorkload ??
				quota?.maxCpuPerWorkload ??
				organizationLimits.maxCpuPerWorkload,
			maxMemoryPerWorkload:
				quota?.maxMemoryPerGpuWorkload ??
				quota?.maxMemoryPerWorkload ??
				organizationLimits.maxMemoryPerWorkload,
			maxDiskPerWorkload:
				quota?.maxDiskPerGpuWorkload ??
				quota?.maxDiskPerWorkload ??
				organizationLimits.maxDiskPerWorkload,
			maxDiskPerNonEphemeralWorkload: null,
		};
	}

	return {
		maxCpuPerWorkload: Math.max(
			quota?.maxCpuPerWorkload ?? 0,
			organizationLimits.maxCpuPerWorkload
		),
		maxMemoryPerWorkload: Math.max(
			quota?.maxMemoryPerWorkload ?? 0,
			organizationLimits.maxMemoryPerWorkload
		),
		maxDiskPerWorkload: Math.max(
			quota?.maxDiskPerWorkload ?? 0,
			organizationLimits.maxDiskPerWorkload
		),
		maxDiskPerNonEphemeralWorkload:
			quota?.maxDiskPerNonEphemeralWorkload ?? null,
	};
}
