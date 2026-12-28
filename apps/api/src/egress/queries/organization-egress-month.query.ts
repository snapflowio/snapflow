/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { OrganizationEgressMonth } from '../entities/organization-egress-month.entity';
import { egressMonthStart } from '../utils/egress-tier.util';

const ADD_WORKLOAD_EGRESS_SQL = `INSERT INTO organization_egress_month
		("organizationId", "monthStartedAt", "egressBytes")
	SELECT workload."organizationId", ?, SUM(sent."egressBytes")
	FROM jsonb_to_recordset(?::jsonb) AS sent("workloadId" text, "egressBytes" numeric)
	JOIN workload ON workload.id = sent."workloadId"
	WHERE sent."egressBytes" > 0
	GROUP BY workload."organizationId"
	ORDER BY workload."organizationId"
	ON CONFLICT ("organizationId", "monthStartedAt") DO UPDATE
		SET "egressBytes" = organization_egress_month."egressBytes" + EXCLUDED."egressBytes"`;

export interface WorkloadEgress {
	workloadId: string;
	egressBytes: string;
}

export async function addWorkloadEgress(
	manager: EntityManager,
	sentAt: Date,
	workloads: readonly WorkloadEgress[]
): Promise<void> {
	if (workloads.length === 0) return;
	await manager.execute(ADD_WORKLOAD_EGRESS_SQL, [
		egressMonthStart(sentAt),
		JSON.stringify(workloads),
	]);
}

export function deleteEgressMonthsBefore(
	manager: EntityManager,
	monthStartedAt: Date
): Promise<number> {
	return manager.nativeDelete(OrganizationEgressMonth, {
		monthStartedAt: { $lt: monthStartedAt },
	});
}
