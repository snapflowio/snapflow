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

export interface ServiceSummary {
	id: string;
	name: string;
	appName: string;
	kind: ServiceKind;
	icon: string | null;
	databaseEngine: DatabaseEngine | null;
	environmentId: string;
	environmentName: string;
	projectId: string;
	projectName: string;
}

const SERVICE_SUMMARIES_SQL = `SELECT s.id, s.name, s."appName", s.kind, s.icon,
		db.engine AS "databaseEngine", s."environmentId",
		e.name AS "environmentName", e."projectId", p.name AS "projectName"
	FROM service s
	JOIN environment e ON e.id = s."environmentId"
	JOIN project p ON p.id = e."projectId"
	LEFT JOIN "database" db ON db."serviceId" = s.id
	WHERE s.id = ANY(ARRAY[?]::uuid[])`;

export async function serviceSummaries(
	manager: EntityManager,
	serviceIds: Iterable<string>
): Promise<Map<string, ServiceSummary>> {
	const ids = [...new Set(serviceIds)];
	if (ids.length === 0) return new Map();
	const services = await manager.execute<ServiceSummary[]>(
		SERVICE_SUMMARIES_SQL,
		[ids]
	);
	return new Map(services.map((service) => [service.id, service]));
}
