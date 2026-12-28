/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';

const CLEARED_ABUSE_SUSPENSIONS_SQL = `SELECT suspension."organizationId" AS id
	FROM organization_suspension suspension
	WHERE suspension.kind = ?
	  AND NOT EXISTS (
	    SELECT 1 FROM abuse_case
	    WHERE abuse_case."organizationId" = suspension."organizationId"
	      AND abuse_case.status <> ?
	      AND abuse_case."organizationSuspendedAt" IS NOT NULL
	  )
	  AND EXISTS (
	    SELECT 1 FROM abuse_case
	    WHERE abuse_case."organizationId" = suspension."organizationId"
	      AND abuse_case.status = ?
	      AND abuse_case."organizationSuspendedAt" IS NOT NULL
	      AND abuse_case."resolvedAt" >= suspension."suspendedAt"
	  )
	ORDER BY suspension."organizationId"
	LIMIT ?`;

export async function clearedAbuseSuspensions(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		CLEARED_ABUSE_SUSPENSIONS_SQL,
		[
			OrganizationSuspensionKind.ABUSE,
			AbuseCaseStatus.RESOLVED,
			AbuseCaseStatus.RESOLVED,
			limit,
		]
	);
	return rows.map(({ id }) => id);
}
