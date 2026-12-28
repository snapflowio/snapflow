/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Job } from '../entities/job.entity';

export const UNHELD_RESOURCE_SQL = `NOT EXISTS (
		SELECT 1 FROM job held
		WHERE held."machineId" = job."machineId"
		  AND held."resourceType" = job."resourceType"
		  AND held."resourceId" = job."resourceId"
		  AND held."heldUntil" > ?
	)`;

export async function releaseHeldJobs(
	manager: EntityManager,
	machineId: string,
	heldJobIds: readonly string[],
	now: Date
): Promise<string[]> {
	await manager.nativeUpdate(
		Job,
		{
			machineId,
			heldUntil: { $ne: null },
			$or: [{ heldUntil: { $lte: now } }, { id: { $nin: [...heldJobIds] } }],
		},
		{ heldUntil: null }
	);
	if (heldJobIds.length === 0) return [];
	const revoked = await manager.find(
		Job,
		{ machineId, id: { $in: [...heldJobIds] }, heldUntil: { $gt: now } },
		{ fields: ['id'], disableIdentityMap: true }
	);
	return revoked.map(({ id }) => id);
}
