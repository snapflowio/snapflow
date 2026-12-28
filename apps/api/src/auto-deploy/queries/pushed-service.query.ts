/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';

const PUSHED_SERVICE_IDS_SQL = ['application', 'compose']
	.map(
		(table) => `SELECT "serviceId" AS id
	FROM ${table}
	WHERE "githubProviderId" = ?
	  AND "sourceType" = ?
	  AND "githubRepositoryId" = ?`
	)
	.join(' UNION ALL ');

const GITHUB_SERVICE_IDS_SQL = `${PUSHED_SERVICE_IDS_SQL} ORDER BY id LIMIT ?`;

export async function githubServiceIds(
	manager: EntityManager,
	providerId: string,
	repositoryId: string,
	limit: number
): Promise<string[]> {
	const source = [providerId, GitProviderType.GITHUB, repositoryId];
	const rows = await manager.execute<{ id: string }[]>(GITHUB_SERVICE_IDS_SQL, [
		...source,
		...source,
		limit,
	]);
	return rows.map(({ id }) => id);
}
