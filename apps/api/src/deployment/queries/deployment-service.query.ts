/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { ServiceKind } from '@snapflow/schemas/service/enums/service-kind.enum';
import {
	DEPLOYMENT_OWNERS_JOIN_SQL,
	DEPLOYMENT_SERVICE_ID_SQL,
} from './deployment-location.query';

export interface DeploymentServiceScope {
	environmentId?: string;
	projectId?: string;
}

const SERVICE_KIND_SQL = 'SELECT kind FROM service WHERE id = ?';

const SCOPED_SERVICE_IDS_SQL = `SELECT s.id
	FROM service s
	JOIN environment e ON e.id = s."environmentId"
	WHERE s."organizationId" = ?
	  AND (?::uuid IS NULL OR e.id = ?::uuid)
	  AND (?::uuid IS NULL OR e."projectId" = ?::uuid)`;

const NAMED_SERVICE_IDS_SQL = `SELECT s.id
	FROM service s
	JOIN environment e ON e.id = s."environmentId"
	JOIN project p ON p.id = e."projectId"
	WHERE s."organizationId" = ?
	  AND (s.name ILIKE ? OR s."appName" ILIKE ? OR e.name ILIKE ? OR p.name ILIKE ?)`;

const RUN_OWNERS_OF_SERVICES_SQL = `WITH services AS (SELECT unnest(ARRAY[?]::uuid[]) AS id)
	SELECT owner.id FROM preview_deployment owner JOIN services ON services.id = owner."serviceId"
	UNION ALL
	SELECT owner.id FROM schedule owner JOIN services ON services.id = owner."serviceId"
	UNION ALL
	SELECT owner.id FROM service_backup owner JOIN services ON services.id = owner."serviceId"
	UNION ALL
	SELECT owner.id FROM volume_archive owner JOIN services ON services.id = owner."serviceId"`;

const SERVICES_OF_DEPLOYMENTS_SQL = `SELECT d.id, ${DEPLOYMENT_SERVICE_ID_SQL} AS "serviceId"
	FROM deployment d
	${DEPLOYMENT_OWNERS_JOIN_SQL}
	WHERE d.id = ANY(ARRAY[?]::uuid[])`;

export async function runOwnerIdsOfServices(
	manager: EntityManager,
	serviceIds: readonly string[]
): Promise<string[]> {
	if (serviceIds.length === 0) return [];
	const owners = await manager.execute<{ id: string }[]>(
		RUN_OWNERS_OF_SERVICES_SQL,
		[[...serviceIds]]
	);
	return owners.map(({ id }) => id);
}

export async function servicesOfDeployments(
	manager: EntityManager,
	deploymentIds: readonly string[]
): Promise<ReadonlyMap<string, string | null>> {
	if (deploymentIds.length === 0) return new Map();
	const deployments = await manager.execute<
		{ id: string; serviceId: string | null }[]
	>(SERVICES_OF_DEPLOYMENTS_SQL, [[...deploymentIds]]);
	return new Map(deployments.map(({ id, serviceId }) => [id, serviceId]));
}

export async function serviceKindOf(
	manager: EntityManager,
	serviceId: string
): Promise<ServiceKind | null> {
	const rows = await manager.execute<{ kind: ServiceKind }[]>(
		SERVICE_KIND_SQL,
		[serviceId]
	);
	return rows[0]?.kind ?? null;
}

export async function scopedServiceIds(
	manager: EntityManager,
	organizationId: string,
	{ environmentId, projectId }: DeploymentServiceScope
): Promise<string[]> {
	const environment = environmentId ?? null;
	const project = projectId ?? null;
	const rows = await manager.execute<{ id: string }[]>(SCOPED_SERVICE_IDS_SQL, [
		organizationId,
		environment,
		environment,
		project,
		project,
	]);
	return rows.map(({ id }) => id);
}

export async function namedServiceIds(
	manager: EntityManager,
	organizationId: string,
	pattern: string
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(NAMED_SERVICE_IDS_SQL, [
		organizationId,
		pattern,
		pattern,
		pattern,
		pattern,
	]);
	return rows.map(({ id }) => id);
}
