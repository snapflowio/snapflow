/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Workload } from '../entities/workload.entity';
import { WorkloadObservedStatus } from '../entities/workload-observed-status.entity';
import {
	backupPredatesStop,
	type StoppedDiskFields,
} from '../utils/state/stopped-disk-backup.util';

export async function backupHoldsStoppedDisk(
	manager: EntityManager,
	workload: StoppedDiskFields &
		Pick<Workload, 'id' | 'machineId' | 'specGeneration' | 'runtimeLifecycle'>
): Promise<boolean> {
	if (workload.runtimeLifecycle === null) return true;
	const observed = await manager.findOne(
		WorkloadObservedStatus,
		{
			workloadId: workload.id,
			machineId: workload.machineId,
			observedSpecGeneration: workload.specGeneration,
		},
		{ fields: ['terminatedAt'], disableIdentityMap: true }
	);
	return (
		observed !== null && !backupPredatesStop(workload, observed.terminatedAt)
	);
}
