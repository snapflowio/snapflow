/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import type { Volume } from '../entities/volume.entity';

export function mountingWorkload(
	manager: EntityManager,
	{ id, organizationId }: Volume
): Promise<Pick<Workload, 'id' | 'name'> | null> {
	return manager
		.createQueryBuilder(Workload, 'workload')
		.where({ organizationId })
		.andWhere('workload.volumes @> ?::jsonb', [
			JSON.stringify([{ volumeId: id }]),
		])
		.andWhere({ desiredState: { $ne: WorkloadDesiredState.DESTROYED } })
		.select(['workload.id', 'workload.name'])
		.getSingleResult();
}
