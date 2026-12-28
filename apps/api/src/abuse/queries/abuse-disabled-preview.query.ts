/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';

const DISABLED_WORKLOADS_SQL = `
	SELECT workload.id AS "workloadId", abuse_case.id AS "caseId"
	FROM workload
	JOIN abuse_case ON abuse_case."ownerKind" = workload."ownerKind"
		AND abuse_case."ownerId" = workload."ownerId"
	WHERE workload.id = ANY(ARRAY[?]::varchar[])
	  AND abuse_case.status <> ?
	  AND abuse_case."previewDisabledAt" IS NOT NULL`;

export async function abuseDisabledSandboxes(
	manager: EntityManager,
	workloadIds: readonly string[]
): Promise<Map<string, string>> {
	if (workloadIds.length === 0) return new Map();
	const rows = await manager.execute<{ workloadId: string; caseId: string }[]>(
		DISABLED_WORKLOADS_SQL,
		[[...new Set(workloadIds)], AbuseCaseStatus.RESOLVED]
	);
	return new Map(rows.map(({ workloadId, caseId }) => [workloadId, caseId]));
}
