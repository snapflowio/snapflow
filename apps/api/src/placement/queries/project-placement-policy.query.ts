/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { PlacementPolicy } from '../../project/dto/fields/placement-policy.field';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';

type OwnerEnvironmentSql = (ownerIdSql: string) => string;

const SERVICE_ENVIRONMENT_SQL: OwnerEnvironmentSql = (ownerIdSql) =>
	`SELECT service."environmentId" FROM service WHERE service.id = ${ownerIdSql}::uuid`;

const OWNER_ENVIRONMENT_SQL: Partial<
	Record<WorkloadOwnerKind, OwnerEnvironmentSql>
> = {
	[WorkloadOwnerKind.SANDBOX]: (ownerIdSql) =>
		`SELECT sandbox."environmentId" FROM sandbox WHERE sandbox.id = ${ownerIdSql}`,
	[WorkloadOwnerKind.SERVICE]: SERVICE_ENVIRONMENT_SQL,
	[WorkloadOwnerKind.BUILD]: SERVICE_ENVIRONMENT_SQL,
	[WorkloadOwnerKind.PREVIEW]: (ownerIdSql) =>
		`SELECT service."environmentId" FROM preview_deployment preview
			JOIN service ON service.id = preview."serviceId"
			WHERE preview.id = ${ownerIdSql}::uuid`,
};

const PREVIEW_SERVICE_SQL: OwnerEnvironmentSql = (ownerIdSql) =>
	`SELECT preview."serviceId"::text FROM preview_deployment preview
		WHERE preview.id = ${ownerIdSql}::uuid`;

const OWNER_SERVICE_SQL: Partial<
	Record<WorkloadOwnerKind, OwnerEnvironmentSql>
> = {
	[WorkloadOwnerKind.SERVICE]: (ownerIdSql) => ownerIdSql,
	[WorkloadOwnerKind.BUILD]: (ownerIdSql) => ownerIdSql,
	[WorkloadOwnerKind.PREVIEW]: (ownerIdSql) =>
		`(${PREVIEW_SERVICE_SQL(ownerIdSql)})`,
};

export function workloadServiceSql(alias: string): string {
	const branches = Object.entries(OWNER_SERVICE_SQL).map(
		([kind, service]) => `WHEN '${kind}' THEN ${service(`${alias}."ownerId"`)}`
	);
	return `(CASE ${alias}."ownerKind" ${branches.join(' ')} END)`;
}

export function workloadEnvironmentSql(alias: string): string {
	const branches = Object.entries(OWNER_ENVIRONMENT_SQL).map(
		([kind, environment]) =>
			`WHEN '${kind}' THEN (${environment(`${alias}."ownerId"`)})`
	);
	return `(CASE ${alias}."ownerKind" ${branches.join(' ')} END)`;
}

async function placementPolicyOf(
	manager: EntityManager,
	environmentSql: string,
	binding: string
): Promise<PlacementPolicy | null> {
	const [row] = await manager.execute<{ placementPolicy: PlacementPolicy }[]>(
		`SELECT project."placementPolicy" FROM environment
		 JOIN project ON project.id = environment."projectId"
		 WHERE environment.id = (${environmentSql})`,
		[binding]
	);
	return row?.placementPolicy ?? null;
}

export function environmentPlacementPolicy(
	manager: EntityManager,
	environmentId: string
): Promise<PlacementPolicy | null> {
	return placementPolicyOf(manager, '?::uuid', environmentId);
}

export function ownerPlacementPolicy(
	manager: EntityManager,
	ownerKind: WorkloadOwnerKind,
	ownerId: string
): Promise<PlacementPolicy | null> {
	const environment = OWNER_ENVIRONMENT_SQL[ownerKind];
	return environment
		? placementPolicyOf(manager, environment('?'), ownerId)
		: Promise.resolve(null);
}
