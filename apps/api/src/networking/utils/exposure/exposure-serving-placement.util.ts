/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import type { Exposure } from '../../entities/exposure.entity';

export function findServingPlacement(
	manager: EntityManager,
	exposure: Pick<Exposure, 'workloadId'>,
	lockMode: LockMode.NONE | LockMode.PESSIMISTIC_READ = LockMode.NONE
): Promise<WorkloadPlacement | null> {
	return manager.findOne(
		WorkloadPlacement,
		{ workloadId: exposure.workloadId, releasedAt: null },
		{ lockMode, refresh: true }
	);
}
