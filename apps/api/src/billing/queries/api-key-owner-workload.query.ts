/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { CAPACITY_HOLD } from '../../workload/values/workload-hold-policy.value';

const RUNNING_HOLD = CAPACITY_HOLD.computeSql('workload');

const RUNNING_OWNER_WORKLOADS_SQL = `
	SELECT count(*)::int AS count FROM workload
	WHERE workload."apiKeyId" = ? AND workload."ownerId" = ? AND ${RUNNING_HOLD.sql}`;

export async function runningOwnerWorkloads(
	manager: EntityManager,
	apiKeyId: string,
	ownerId: string
): Promise<number> {
	const [running] = await manager.execute<{ count: number }[]>(
		RUNNING_OWNER_WORKLOADS_SQL,
		[apiKeyId, ownerId, ...RUNNING_HOLD.bindings]
	);
	return running.count;
}
