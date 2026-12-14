/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const FUNDING_CANDIDATES_SQL = `
	SELECT DISTINCT price."customerOrganizationId" AS id
	FROM placement_price price
	WHERE price."endedAt" IS NULL
	UNION
	SELECT funding."organizationId" AS id
	FROM organization_funding funding
	WHERE funding."runwayWarning" IS NOT NULL
	   OR (funding."computeStoppedAt" IS NOT NULL AND funding."archivesDeletedAt" IS NULL)
	LIMIT ?`;

export async function fundingPolicyCandidates(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(FUNDING_CANDIDATES_SQL, [
		limit,
	]);
	return rows.map(({ id }) => id);
}
