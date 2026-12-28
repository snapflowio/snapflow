/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const TAG_USAGE_SQL = `SELECT tag.id AS "tagId",
		(SELECT count(*)::int FROM project_tag
			WHERE project_tag."tagId" = tag.id
			  AND (? OR project_tag."projectId" = ANY(ARRAY[?]::uuid[]))) AS "projectCount",
		(SELECT count(*)::int FROM service_tag
			WHERE service_tag."tagId" = tag.id
			  AND (? OR service_tag."serviceId" = ANY(ARRAY[?]::uuid[]))) AS "serviceCount"
	FROM tag
	WHERE tag."organizationId" = ?`;

export interface TagUsage {
	projectCount: number;
	serviceCount: number;
}

export interface TagUsageScope {
	projectIds: readonly string[] | null;
	serviceIds: readonly string[] | null;
}

export async function tagUsage(
	manager: EntityManager,
	organizationId: string,
	{ projectIds, serviceIds }: TagUsageScope
): Promise<Map<string, TagUsage>> {
	const rows = await manager.execute<(TagUsage & { tagId: string })[]>(
		TAG_USAGE_SQL,
		[
			projectIds === null,
			[...(projectIds ?? [])],
			serviceIds === null,
			[...(serviceIds ?? [])],
			organizationId,
		]
	);
	return new Map(
		rows.map(({ tagId, projectCount, serviceCount }) => [
			tagId,
			{ projectCount, serviceCount },
		])
	);
}
