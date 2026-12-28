/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const SNAPSHOT_LAST_USED_THROTTLE_SECONDS = 60;

const TOUCH_SNAPSHOT_LAST_USED_SQL = `UPDATE snapshot
	SET "lastUsedAt" = ?::timestamptz, "updatedAt" = now()
	WHERE id = (
		SELECT candidate.id FROM snapshot AS candidate
		WHERE candidate.name = ?
		  AND (candidate."organizationId" = ? OR candidate.general)
		ORDER BY (candidate."organizationId" = ?) DESC NULLS LAST, candidate.general ASC
		LIMIT 1
	)
	AND ("lastUsedAt" IS NULL OR "lastUsedAt" < ?::timestamptz - make_interval(secs => ?))`;

export async function touchSnapshotLastUsed(
	manager: EntityManager,
	params: Readonly<{
		snapshotName: string;
		organizationId: string;
		usedAt: Date;
	}>
): Promise<void> {
	await manager.execute(TOUCH_SNAPSHOT_LAST_USED_SQL, [
		params.usedAt,
		params.snapshotName,
		params.organizationId,
		params.organizationId,
		params.usedAt,
		SNAPSHOT_LAST_USED_THROTTLE_SECONDS,
	]);
}
