/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../../workload/entities/workload.entity';

export const WORKLOAD_QUOTA_RESOURCES = [
	'cpu',
	'memory',
	'disk',
	'gpu',
] as const;

export type WorkloadQuotaResource = (typeof WORKLOAD_QUOTA_RESOURCES)[number];

export type WorkloadResourceAmounts = Record<WorkloadQuotaResource, number>;

export function workloadQuotaUsage(
	workload: Pick<Workload, 'cpu' | 'mem' | 'disk' | 'gpu'>
): WorkloadResourceAmounts {
	return {
		cpu: workload.cpu,
		memory: workload.mem,
		disk: workload.disk,
		gpu: workload.gpu,
	};
}
