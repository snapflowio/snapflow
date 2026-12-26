/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import { WorkloadNotFoundException } from '../../../workload/exceptions/workload-not-found.exception';

export async function findExposureWorkload(
	manager: EntityManager,
	organizationId: string,
	workloadId: string
): Promise<Workload> {
	const workload = await manager.findOne(Workload, {
		id: workloadId,
		organizationId,
		state: { $ne: WorkloadState.DESTROYED },
	});
	if (!workload) throw new WorkloadNotFoundException(workloadId);
	return workload;
}
