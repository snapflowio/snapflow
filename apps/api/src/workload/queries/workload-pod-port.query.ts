/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { PodPort } from '../../machine/dto/contract/workload-pod.dto';

const WORKLOAD_POD_PORTS_SQL = `SELECT id, "runtimeSpec"->'pod'->'ports' AS ports
	FROM workload
	WHERE id = ANY(ARRAY[?]::varchar[])
		AND "runtimeSpec"->'pod'->'ports' IS NOT NULL`;

export async function workloadPodPorts(
	manager: EntityManager,
	workloadIds: readonly string[]
): Promise<ReadonlyMap<string, readonly PodPort[]>> {
	if (workloadIds.length === 0) return new Map();
	const rows = await manager.execute<{ id: string; ports: PodPort[] }[]>(
		WORKLOAD_POD_PORTS_SQL,
		[[...workloadIds]]
	);
	return new Map(rows.map(({ id, ports }) => [id, ports]));
}
