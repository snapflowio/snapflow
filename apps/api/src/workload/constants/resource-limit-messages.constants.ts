/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { countLabel } from '../../common/utils/count-label.util';
import type { QuotaTierLimitKey } from '../../organization/types/quota-tier.types';
import type { WorkloadQuotaResource } from '../../organization/utils/organization-usage.util';

export type PerWorkloadResource = 'cpu' | 'memory' | 'disk';

export const TOTAL_QUOTA_TIER_LIMIT = {
	cpu: 'totalCpu',
	memory: 'totalMemory',
	disk: 'totalDisk',
	gpu: 'totalGpu',
} as const satisfies Record<WorkloadQuotaResource, QuotaTierLimitKey>;

export const PER_WORKLOAD_TIER_LIMIT = {
	cpu: 'maxCpuPerWorkload',
	memory: 'maxMemoryPerWorkload',
	disk: 'maxDiskPerWorkload',
} as const satisfies Record<PerWorkloadResource, QuotaTierLimitKey>;

const STOP_WORKLOADS_MESSAGE = 'Stop services or sandboxes you no longer need.';

const ARCHIVE_WORKLOADS_MESSAGE =
	'Delete services, or archive sandboxes, that you no longer need to free disk.';

export const QUOTA_EXCEEDED_MESSAGE = {
	cpu: (maximum, tierHint) =>
		`Organization CPU limit reached: services and sandboxes may use at most ${countLabel(maximum, 'vCPU')} in total. ${STOP_WORKLOADS_MESSAGE} ${tierHint}`,
	memory: (maximum, tierHint) =>
		`Organization memory limit reached: services and sandboxes may use at most ${maximum} GiB in total. ${STOP_WORKLOADS_MESSAGE} ${tierHint}`,
	disk: (maximum, tierHint) =>
		`Organization disk limit reached: services and sandboxes may use at most ${maximum} GiB in total. ${ARCHIVE_WORKLOADS_MESSAGE} ${tierHint}`,
	gpu: (maximum, tierHint) =>
		`Organization GPU limit reached: services and sandboxes may use at most ${countLabel(maximum, 'GPU')} in total. ${tierHint}`,
} as const satisfies Record<
	WorkloadQuotaResource,
	(maximum: number, tierHint: string) => string
>;

export const PER_WORKLOAD_LIMIT_EXCEEDED_MESSAGE = {
	cpu: (requested, maximum, tierHint) =>
		`This workload requests ${countLabel(requested, 'vCPU')}, above the per-workload limit of ${maximum}. Request fewer vCPUs. ${tierHint}`,
	memory: (requested, maximum, tierHint) =>
		`This workload requests ${requested} GiB of memory, above the per-workload limit of ${maximum} GiB. Request less memory. ${tierHint}`,
	disk: (requested, maximum, tierHint) =>
		`This workload requests ${requested} GiB of disk, above the per-workload limit of ${maximum} GiB. Request less disk. ${tierHint}`,
} as const satisfies Record<
	PerWorkloadResource,
	(requested: number, maximum: number, tierHint: string) => string
>;

export const PERSISTENT_DISK_LIMIT_EXCEEDED_MESSAGE = (
	requested: number,
	maximum: number
) =>
	`This workload requests ${requested} GiB of disk, above the ${maximum} GiB limit for standard sandboxes. Create an ephemeral sandbox, or request less disk.`;

export const PERSISTENT_WORKLOAD_NOT_ALLOWED_MESSAGE =
	'This organization may only run ephemeral sandboxes. Create the sandbox in ephemeral mode.';

export const GPU_SNAPSHOT_NOT_ALLOWED_MESSAGE = (tierHint: string) =>
	`This organization has no GPU quota, so it cannot build a GPU snapshot. Build a snapshot without GPUs. ${tierHint}`;
