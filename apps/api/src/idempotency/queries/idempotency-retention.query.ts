/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const PRUNE_EXPIRED_SQL = `
	DELETE FROM api_idempotency_record
	WHERE id IN (
		SELECT id
		FROM api_idempotency_record
		WHERE "expiresAt" <= now()
		ORDER BY "expiresAt" ASC
		LIMIT ?
		FOR UPDATE SKIP LOCKED
	)
	RETURNING id`;

export async function pruneExpiredIdempotencyRecords(
	manager: EntityManager,
	batchSize: number
): Promise<number> {
	const removed = await manager.execute<{ id: string }[]>(PRUNE_EXPIRED_SQL, [
		batchSize,
	]);
	return removed.length;
}
