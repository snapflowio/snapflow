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
import { serviceMachineSql } from '../../environment/queries/environment-machine.query';
import type { ServiceDomainDto } from '../dto/service-list.dto';

const SERVICE_DETAILS_SQL = `SELECT s.id AS "serviceId",
		e.name AS "environmentName",
		e."projectId",
		p.name AS "projectName",
		db.engine AS "databaseEngine",
		${serviceMachineSql('s', 'e')} AS "effectiveMachineId",
		latest."deployedAt" AS "lastDeployedAt",
		COALESCE(hosts.domains, '[]'::jsonb) AS domains
	FROM service s
	JOIN environment e ON e.id = s."environmentId"
	JOIN project p ON p.id = e."projectId"
	LEFT JOIN "database" db ON db."serviceId" = s.id
	LEFT JOIN LATERAL (
		SELECT COALESCE(d."finishedAt", d."startedAt", d."createdAt") AS "deployedAt"
		FROM deployment d
		WHERE d."serviceId" = s.id AND d."queueGroup" IS NOT NULL
		ORDER BY d."createdAt" DESC, d.id DESC
		LIMIT 1
	) latest ON true
	LEFT JOIN LATERAL (
		SELECT jsonb_agg(
			jsonb_build_object('host', d.host, 'path', d.path, 'https', d.https)
			ORDER BY d."createdAt", d.id
		) AS domains
		FROM domain d
		WHERE d."serviceId" = s.id AND d.enabled
	) hosts ON true
	WHERE s.id = ANY(ARRAY[?]::uuid[])`;

export interface ServiceListingDetails {
	environmentName: string;
	projectId: string;
	projectName: string;
	databaseEngine: DatabaseEngine | null;
	effectiveMachineId: string | null;
	lastDeployedAt: Date | null;
	domains: ServiceDomainDto[];
}

type ServiceDetailsRow = ServiceListingDetails & { serviceId: string };

export async function serviceListingDetails(
	manager: EntityManager,
	serviceIds: readonly string[]
): Promise<Map<string, ServiceListingDetails>> {
	const rows = await manager.execute<ServiceDetailsRow[]>(SERVICE_DETAILS_SQL, [
		[...serviceIds],
	]);
	return new Map(
		rows.map(({ serviceId, lastDeployedAt, ...details }) => [
			serviceId,
			{
				...details,
				lastDeployedAt: lastDeployedAt ? new Date(lastDeployedAt) : null,
			},
		])
	);
}
