/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import type { VolumeFilter } from '../../volume/utils/volume-scope.util';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';

const USED_BY_SERVICE_SQL = `exists (
	select 1 from service where service."dataVolumeId" = volume.id
)`;

const MOUNTED_BY_WORKLOAD_SQL = `exists (
	select 1 from workload
	where workload.volumes @> jsonb_build_array(jsonb_build_object('volumeId', volume.id))
	  and workload."desiredState" <> ?
)`;

interface UsableDataVolumeFilter {
	organizationId: string;
	engine: DatabaseEngine;
	visible: VolumeFilter;
}

export function usableDataVolumes(
	manager: EntityManager,
	{ organizationId, engine, visible }: UsableDataVolumeFilter
): Promise<Volume[]> {
	return manager
		.createQueryBuilder(Volume, 'volume')
		.where({
			$and: [
				{
					organizationId,
					state: VolumeState.READY,
					activeAttachmentId: null,
				},
				visible,
			],
		})
		.andWhere(`volume."databaseData"->>'engine' = ?`, [engine])
		.andWhere(`not ${USED_BY_SERVICE_SQL}`)
		.andWhere(`not ${MOUNTED_BY_WORKLOAD_SQL}`, [
			WorkloadDesiredState.DESTROYED,
		])
		.orderBy({ createdAt: 'desc' })
		.getResultList();
}
