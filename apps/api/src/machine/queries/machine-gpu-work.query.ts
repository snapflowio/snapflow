/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException } from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { WORKLOAD_WORKER_LIMITS } from '../../workload/constants/workload.constants';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { GpuCardErrorCode } from '../constants/machine-gpu.constants';
import type { Machine } from '../entities/machine.entity';

export async function cpuCustomerWorkloadCount(
	manager: EntityManager,
	machineId: string
): Promise<number> {
	const [row] = await manager.execute<{ total: number }[]>(
		`SELECT count(*)::int AS total FROM workload
		WHERE workload."machineId" = ? AND workload."desiredState" <> ?
			AND NOT EXISTS (SELECT 1 FROM workload renter WHERE renter."machineId" = workload."machineId"
				AND renter."organizationId" = workload."organizationId"
				AND renter.gpu > 0 AND renter."desiredState" <> ?)`,
		[machineId, WorkloadDesiredState.DESTROYED, WorkloadDesiredState.DESTROYED]
	);
	return row?.total ?? 0;
}

export function gpuWorkChanging(): ConflictException {
	return new ConflictException(
		apiError(
			GpuCardErrorCode.BUSY,
			'Work on the GPUs of this machine is starting or changing. Try again in a moment'
		)
	);
}

export async function assertGpuWorkReported(
	manager: EntityManager,
	{ id, gpuCards }: Pick<Machine, 'id' | 'gpuCards'>
): Promise<void> {
	const unreported = await manager.count(Workload, {
		id: { $nin: gpuCards.flatMap(({ workloadId }) => workloadId ?? []) },
		machineId: id,
		gpu: { $gt: 0 },
		desiredState: WorkloadDesiredState.STARTED,
		state: { $ne: WorkloadState.ERROR },
	});
	if (unreported > 0) throw gpuWorkChanging();
}

export function gpuWorkUnderPresentHosts(
	manager: EntityManager
): Promise<{ id: string; machineId: string }[]> {
	return manager.execute(
		`SELECT workload.id, workload."machineId"
		FROM machine
		CROSS JOIN LATERAL jsonb_array_elements(machine."gpuCards") card
		JOIN workload ON workload.id::text = card->>'workloadId'
			AND workload."machineId" = machine.id
		WHERE machine."hostPresent" AND machine."rentGpuOnlyWhenIdle"
			AND (card->>'drawsScreen')::boolean
			AND workload."placementInterruptible"
			AND workload."desiredState" = ? AND workload.state = ? AND NOT workload.pending
		LIMIT ?`,
		[
			WorkloadDesiredState.STARTED,
			WorkloadState.STARTED,
			WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
		]
	);
}
