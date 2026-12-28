/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { getEffectivePerWorkloadLimits } from '../../organization/utils/workload-limits.util';
import type { PerWorkloadResource } from '../constants/resource-limit-messages.constants';

export type PerWorkloadLimits = ReturnType<
	typeof getEffectivePerWorkloadLimits
>;

export type PerWorkloadRequest = Partial<Record<PerWorkloadResource, number>>;

export interface PerWorkloadViolation {
	resource: PerWorkloadResource;
	requested: number;
	maximum: number;
}

const PER_WORKLOAD_LIMIT_FIELD = {
	cpu: 'maxCpuPerWorkload',
	memory: 'maxMemoryPerWorkload',
	disk: 'maxDiskPerWorkload',
} as const satisfies Record<PerWorkloadResource, keyof PerWorkloadLimits>;

const PER_WORKLOAD_RESOURCES: readonly PerWorkloadResource[] = [
	'cpu',
	'memory',
	'disk',
];

export function perWorkloadViolation(
	request: PerWorkloadRequest,
	limits: PerWorkloadLimits
): PerWorkloadViolation | null {
	for (const resource of PER_WORKLOAD_RESOURCES) {
		const requested = request[resource];
		const maximum = limits[PER_WORKLOAD_LIMIT_FIELD[resource]];
		if (requested !== undefined && requested > maximum) {
			return { resource, requested, maximum };
		}
	}
	return null;
}
