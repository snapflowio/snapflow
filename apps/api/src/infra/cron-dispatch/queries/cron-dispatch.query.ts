/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { CronOwner } from '../types/cron-dispatch.types';

type DueOwnerRow = Pick<CronOwner, 'id' | 'cronExpression' | 'timezone'> & {
	nextRunAt: string | Date;
};

export interface DueCronOwner extends Omit<DueOwnerRow, 'nextRunAt'> {
	dueAt: Date;
}

export async function dueCronOwnerIds(
	manager: EntityManager,
	table: string,
	now: Date,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT id FROM "${table}"
			WHERE enabled AND "nextRunAt" <= ?
			ORDER BY "nextRunAt" ASC, id ASC
			LIMIT ?`,
		[now, limit]
	);
	return rows.map(({ id }) => id);
}

export async function claimDueCronOwner(
	manager: EntityManager,
	table: string,
	ownerId: string,
	now: Date
): Promise<DueCronOwner | null> {
	const [row] = await manager.execute<DueOwnerRow[]>(
		`SELECT id, "cronExpression", timezone, "nextRunAt" FROM "${table}"
			WHERE id = ? AND enabled AND "nextRunAt" <= ?
			FOR UPDATE SKIP LOCKED`,
		[ownerId, now]
	);
	if (!row) return null;
	const { nextRunAt, ...owner } = row;
	return { ...owner, dueAt: new Date(nextRunAt) };
}

export async function rescheduleCronOwner(
	manager: EntityManager,
	table: string,
	ownerId: string,
	nextRunAt: Date | null
): Promise<void> {
	await manager.execute(`UPDATE "${table}" SET "nextRunAt" = ? WHERE id = ?`, [
		nextRunAt,
		ownerId,
	]);
}
