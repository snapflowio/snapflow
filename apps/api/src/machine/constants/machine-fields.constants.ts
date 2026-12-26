/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MACHINE_DESCRIPTIONS = {
	allocatedMemoryMiB:
		'Memory committed to sandboxes in MiB, each counted as its guest memory plus the VM memory overhead',
	allocatableMemoryMiB:
		'Memory in MiB the machine admits sandboxes against: its RAM, less the host reserve, capped by the offer',
	vmMemoryOverheadMiB:
		'Memory in MiB each sandbox VM consumes beyond its guest memory',
	vcpuGranularity:
		'vCPUs the machine admits as one unit; each sandbox takes its vCPUs rounded up to a multiple of this',
	sharesCoresAcrossTeams:
		'Whether sandboxes and services of different teams may share cores on the machine; otherwise each team gets cores of its own',
	runtimeCapabilities:
		'MicroVM machine, artifact, and runtime feature capabilities',
} as const;

export const MACHINE_EXAMPLES = {
	cpu: 8,
	allocatableMemoryMiB: 15360,
	vmMemoryOverheadMiB: 256,
	vcpuGranularity: 2,
	diskGiB: 100,
	allocatedMemoryMiB: 5376,
	cpuUsagePercentage: 45.6,
	memoryUsagePercentage: 68.2,
	diskUsagePercentage: 33.8,
	allocatedCpu: 4000,
	allocatedDiskGiB: 50000,
	snapshotCount: 12,
	startedWorkloads: 5,
} as const;

export const MACHINE_APP_VERSION_EXAMPLE = 'v0.0.0-dev';
