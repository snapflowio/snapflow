/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Workload } from '../entities/workload.entity';

export async function hydrateWorkloads(
	entityManager: EntityManager,
	rows: readonly { id: string }[],
	filter: FilterQuery<Workload> = {}
): Promise<Workload[]> {
	if (rows.length === 0) return [];
	const sandboxes = await entityManager.find(Workload, {
		$and: [{ id: { $in: rows.map(({ id }) => id) } }, filter],
	});
	const workloadById = new Map(
		sandboxes.map((workload) => [workload.id, workload])
	);
	return rows.flatMap(({ id }) => {
		const workload = workloadById.get(id);
		return workload ? [workload] : [];
	});
}
