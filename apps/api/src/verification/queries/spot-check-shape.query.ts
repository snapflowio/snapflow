/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { PlacementPrice } from '../../marketplace/entities/placement-price.entity';
import { SPOT_CHECK } from '../constants/spot-check.constants';

type SampledPlacementShape = Pick<
	PlacementPrice,
	'cpu' | 'memoryGib' | 'diskGib' | 'gpu'
>;

export async function sampleCustomerPlacementShape(
	manager: EntityManager,
	machineId: string,
	since: Date,
	excludedOrganizationIds: readonly string[],
	rentsGpu: boolean
): Promise<SampledPlacementShape | null> {
	const [row] = await manager.execute<SampledPlacementShape[]>(
		`SELECT cpu, "memoryGib", "diskGib", gpu
		   FROM "placement_price"
		  WHERE "machineId" = ?
		    AND "startedAt" >= ?
		    AND "customerOrganizationId" <> ALL(ARRAY[?]::uuid[])
		    AND (gpu > 0) = ?
		    AND "diskGib" >= ?
		  ORDER BY random()
		  LIMIT 1`,
		[
			machineId,
			since,
			excludedOrganizationIds,
			rentsGpu,
			rentsGpu ? SPOT_CHECK.GPU_MINIMUM_DISK_GIB : 0,
		]
	);
	return row ?? null;
}
