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
	SELECT price."customerOrganizationId" AS id
	FROM placement_price price
	WHERE price."endedAt" IS NULL
	UNION
	SELECT period."customerOrganizationId" AS id
	FROM volume_usage_period period
	WHERE period."endAt" IS NULL
	UNION
	SELECT organization.id
	FROM organization
	CROSS JOIN LATERAL (
		SELECT charge."amountMicroUsd", charge."owedMicroUsd"
		FROM storage_charge charge
		WHERE charge."organizationId" = organization.id
		ORDER BY charge."serviceHour" DESC
		LIMIT 1
	) last
	WHERE organization."deletedAt" IS NULL
	  AND (last."amountMicroUsd" > 0 OR last."owedMicroUsd" > 0)
	UNION
	SELECT funding."organizationId" AS id
	FROM organization_funding funding
	JOIN organization ON organization.id = funding."organizationId"
	WHERE organization."deletedAt" IS NULL
	  AND (funding."runwayWarning" IS NOT NULL OR funding."computeStoppedAt" IS NOT NULL
		OR funding."storageUnpaidSince" IS NOT NULL)
	UNION
	SELECT workload."organizationId" AS id
	FROM workload
	WHERE workload."fundsStoppedAt" IS NOT NULL`;

export async function fundingPolicyCandidates(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(FUNDING_CANDIDATES_SQL);
	return rows.map(({ id }) => id);
}
