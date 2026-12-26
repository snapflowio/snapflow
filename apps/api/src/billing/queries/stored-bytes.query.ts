/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { STORED_PARTS } from './stored-parts.query';

export interface StoredBytes {
	organizationId: string;
	storedBytes: bigint;
}

export async function storedBytes(
	manager: EntityManager,
	organizationId: string | null = null
): Promise<StoredBytes[]> {
	const rows = await manager.execute<
		{ organizationId: string; storedBytes: string }[]
	>(
		`WITH stored AS (${STORED_PARTS.sql})
		SELECT stored."organizationId", sum(stored.bytes)::text AS "storedBytes"
		FROM stored
		JOIN organization ON organization.id = stored."organizationId"
		WHERE organization."deletedAt" IS NULL
		  AND (?::uuid IS NULL OR stored."organizationId" = ?::uuid)
		GROUP BY stored."organizationId"
		HAVING sum(stored.bytes) > 0
		ORDER BY stored."organizationId"`,
		[...STORED_PARTS.bindings, organizationId, organizationId]
	);
	return rows.map((row) => ({
		organizationId: row.organizationId,
		storedBytes: BigInt(row.storedBytes),
	}));
}
