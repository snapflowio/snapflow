/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_GPU,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import type { Workload } from '../../workload/entities/workload.entity';
import type { Snapshot } from '../entities/snapshot.entity';
import { SnapshotErrorCode } from '../enums/snapshot-error-code.enum';

interface RequestedResources {
	cpu?: number;
	memory?: number;
	disk?: number;
	gpu?: number;
}

export type SnapshotWorkloadShape = Pick<
	Workload,
	'cpu' | 'mem' | 'disk' | 'gpu' | 'gpuType'
>;

type WorkloadSnapshot = Pick<
	Snapshot,
	'name' | 'cpu' | 'mem' | 'disk' | 'size' | 'gpu' | 'gpuType'
>;

function minimumDiskGiB(snapshot: Pick<Snapshot, 'disk' | 'size'>): number {
	return Math.max(snapshot.disk, Math.ceil(snapshot.size ?? 0));
}

function assertDiskFitsSnapshot(
	diskGiB: number,
	snapshot: Pick<Snapshot, 'name' | 'disk' | 'size'>
): void {
	const minimum = minimumDiskGiB(snapshot);
	if (diskGiB >= minimum) return;
	throw new BadRequestException(
		apiError(
			SnapshotErrorCode.DISK_TOO_SMALL,
			`Snapshot ${snapshot.name} needs a disk of at least ${minimum} GiB, but the request asks for ${diskGiB} GiB. Request at least ${minimum} GiB of disk, or use a smaller snapshot.`
		)
	);
}

export function snapshotWorkloadShape(
	requested: RequestedResources,
	snapshot: WorkloadSnapshot | null
): SnapshotWorkloadShape {
	if (!snapshot) {
		return {
			cpu: requested.cpu ?? DEFAULT_WORKLOAD_CPU,
			mem: requested.memory ?? DEFAULT_WORKLOAD_MEMORY_GIB,
			disk: requested.disk ?? DEFAULT_WORKLOAD_DISK_GIB,
			gpu: requested.gpu ?? DEFAULT_WORKLOAD_GPU,
			gpuType: null,
		};
	}
	const disk = requested.disk ?? minimumDiskGiB(snapshot);
	assertDiskFitsSnapshot(disk, snapshot);
	const gpu = requested.gpu ?? snapshot.gpu;
	return {
		cpu: requested.cpu ?? snapshot.cpu,
		mem: requested.memory ?? snapshot.mem,
		disk,
		gpu,
		gpuType: gpu > 0 ? (snapshot.gpuType ?? null) : null,
	};
}
