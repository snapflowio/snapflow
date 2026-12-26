/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { DatabaseEngine } from '@snapflow/schemas/database/enums/database-engine.enum';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { EFFECTIVE_BILLING_LINE_AMOUNT_SQL } from '../utils/line-item/billing-line-query.util';
import { LINE_ATTRIBUTION_SQL } from './billing-resource.query';

export interface ProjectUsageRow {
	forService: boolean;
	forSandbox: boolean;
	attributed: boolean;
	projectId: string | null;
	projectName: string | null;
	environmentId: string | null;
	environmentName: string | null;
	serviceId: string | null;
	serviceName: string | null;
	sandboxId: string | null;
	sandboxName: string | null;
	kind: ServiceKind | null;
	icon: string | null;
	databaseEngine: DatabaseEngine | null;
	totalMicroUsd: string;
}

export interface ProjectUsageFilter {
	organizationId: string;
	from?: Date;
	to?: Date;
}

const PROJECT_USAGE_SQL = `SELECT usage."serviceId" IS NOT NULL AS "forService",
		usage."sandboxId" IS NOT NULL AS "forSandbox",
		usage."projectId" IS NOT NULL AS attributed,
		project.id AS "projectId", project.name AS "projectName",
		environment.id AS "environmentId", environment.name AS "environmentName",
		service.id AS "serviceId", service.name AS "serviceName",
		sandbox.id AS "sandboxId", sandbox.name AS "sandboxName",
		service.kind, service.icon, db.engine AS "databaseEngine",
		SUM(${EFFECTIVE_BILLING_LINE_AMOUNT_SQL}) AS "totalMicroUsd"
	FROM "billing_line_item" line
	JOIN ${LINE_ATTRIBUTION_SQL} usage ON usage."sourceId" = line."sourceId"
	LEFT JOIN project ON project.id = usage."projectId"
	LEFT JOIN environment ON environment.id = usage."environmentId"
	LEFT JOIN service ON service.id = usage."serviceId"
	LEFT JOIN workload sandbox ON usage."projectId" IS NOT NULL AND sandbox.id = usage."sandboxId"::text
		AND sandbox."desiredState" <> ?
	LEFT JOIN "database" db ON db."serviceId" = service.id
	WHERE line."customerOrganizationId" = ?
	  AND (?::timestamptz IS NULL OR line."periodEnd" >= ?::timestamptz)
	  AND (?::timestamptz IS NULL OR line."periodEnd" < ?::timestamptz)
	GROUP BY 1, 2, 3, project.id, environment.id, service.id, sandbox.id, db.engine
	ORDER BY "totalMicroUsd" DESC`;

export function projectUsageRows(
	manager: EntityManager,
	{ organizationId, from, to }: ProjectUsageFilter
): Promise<ProjectUsageRow[]> {
	const start = from ?? null;
	const end = to ?? null;
	return manager.execute<ProjectUsageRow[]>(PROJECT_USAGE_SQL, [
		WorkloadDesiredState.DESTROYED,
		organizationId,
		start,
		start,
		end,
		end,
	]);
}
