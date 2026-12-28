/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { WorkloadState } from '../../workload/enums/workload-state.enum';

export interface BuildContextObject {
	key: string;
	organizationId: string;
	hash: string;
}

const REFERENCED_BUILD_CONTEXTS_SQL = `SELECT candidate.key
	FROM unnest(ARRAY[?]::text[], ARRAY[?]::uuid[], ARRAY[?]::text[])
		AS candidate(key, "organizationId", hash)
	WHERE EXISTS (
		SELECT 1 FROM build_info
		WHERE (
			EXISTS (SELECT 1 FROM snapshot
				WHERE snapshot."buildInfoSnapshotRef" = build_info."snapshotRef"
				  AND snapshot."organizationId" = candidate."organizationId")
			OR EXISTS (SELECT 1 FROM workload
				WHERE workload."buildInfoSnapshotRef" = build_info."snapshotRef"
				  AND workload."organizationId" = candidate."organizationId"
				  AND workload.state <> ?)
		)
		AND candidate.hash = ANY(string_to_array(build_info."contextHashes", ','))
	) OR EXISTS (
		SELECT 1 FROM application
		JOIN service ON service.id = application."serviceId"
		WHERE service."organizationId" = candidate."organizationId"
		  AND application."dropArchiveHash" = candidate.hash
	)`;

export async function referencedBuildContexts(
	manager: EntityManager,
	objects: readonly BuildContextObject[]
): Promise<Set<string>> {
	if (objects.length === 0) return new Set();
	const rows = await manager.execute<{ key: string }[]>(
		REFERENCED_BUILD_CONTEXTS_SQL,
		[
			objects.map(({ key }) => key),
			objects.map(({ organizationId }) => organizationId),
			objects.map(({ hash }) => hash),
			WorkloadState.DESTROYED,
		]
	);
	return new Set(rows.map(({ key }) => key));
}
