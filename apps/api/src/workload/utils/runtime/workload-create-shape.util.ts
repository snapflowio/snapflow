/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GpuType } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import type { ResolvedPlacement } from '../../../placement/utils/workload-placement.util';
import type { WorkloadImageSource } from '../../../snapshot/services/sandbox-snapshot-lookup.service';
import type { SnapshotWorkloadShape } from '../../../snapshot/utils/snapshot-shape.util';
import type { Workload } from '../../entities/workload.entity';

export function withGpuType(
	shape: SnapshotWorkloadShape,
	gpuType: GpuType | null | undefined
): SnapshotWorkloadShape {
	return shape.gpu > 0 && gpuType ? { ...shape, gpuType } : shape;
}

export function rentedSnapshotShape(
	shape: SnapshotWorkloadShape,
	{ wholeMachine }: ResolvedPlacement
): SnapshotWorkloadShape {
	if (!wholeMachine) return shape;
	return {
		...shape,
		cpu: wholeMachine.cpu,
		mem: wholeMachine.memoryGiB,
		gpu: wholeMachine.gpu,
		gpuType: wholeMachine.gpuType,
	};
}

export function applyImageSource(
	workload: Workload,
	source: WorkloadImageSource,
	shape: SnapshotWorkloadShape
): void {
	workload.gpuType = shape.gpuType;
	workload.snapshot = source.snapshot?.name ?? null;
	workload.sourceImage = source.snapshot ? null : source.ref;
}

export function applyBuildSource(
	workload: Workload,
	buildInfo: NonNullable<Workload['buildInfo']>,
	gpuTypes: readonly GpuType[] | undefined
): void {
	workload.buildInfo = buildInfo;
	workload.gpuType = gpuTypes?.length === 1 ? gpuTypes[0] : null;
}
