/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { DeployTarget } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { containerIsolationSql } from '../../machine/utils/machine-tenancy.util';
import { LOST_MACHINE_RELOCATION } from '../../service/constants/service.constants';
import { ServiceRolloutStage } from '../../service/enums/service-rollout-stage.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { displacedWorkloadSql } from '../../workload/utils/state/displaced-workload.util';

const PRECEDENCE = {
	ROLLOUT: 0,
	RELOCATION: 1,
	SERVICE: 2,
	DATA_VOLUME: 3,
	SANDBOX: 4,
} as const;

const UNFINISHED_RELOCATION_SQL = `relocation.kind = '${DeploymentKind.RELOCATE}'
			AND relocation.status IN (${sqlValueList([DeploymentStatus.QUEUED, DeploymentStatus.RUNNING])})`;

const DISPLACED_FROM_DATA_SQL = `EXISTS (
		SELECT 1 FROM workload displaced_workload
		WHERE displaced_workload."ownerKind" = '${WorkloadOwnerKind.SERVICE}'
			AND displaced_workload."ownerId" = placed_service.id::text
			AND displaced_workload."machineId" = placed_volume."homeMachineId"
			AND ${displacedWorkloadSql('displaced_workload')}
	)`;

function movesAway(deploymentId: string): string {
	return `EXISTS (
		SELECT 1 FROM deployment relocation
		WHERE relocation."queueGroup" = placed_service.id
			AND ${UNFINISHED_RELOCATION_SQL}
			AND relocation.id IS DISTINCT FROM ${deploymentId}
	)`;
}

function servicePlacesSql(services: string): string {
	return `SELECT placed_rollout."machineId", ${PRECEDENCE.ROLLOUT} AS precedence, placed_rollout."createdAt" AS since,
		placed_volume.id IS NOT NULL AS "hasData"
	FROM service placed_service
	JOIN service_rollout placed_rollout ON placed_rollout."serviceId" = placed_service.id
		AND placed_rollout.stage = '${ServiceRolloutStage.STARTING}'
	LEFT JOIN volume placed_volume ON placed_volume.id = placed_service."dataVolumeId"
	WHERE ${services} AND placed_rollout."machineId" IS NOT NULL
	UNION ALL
	SELECT relocation."machineId", ${PRECEDENCE.RELOCATION}, relocation."createdAt",
		placed_service."dataVolumeId" IS NOT NULL
	FROM service placed_service
	JOIN deployment relocation ON relocation."queueGroup" = placed_service.id
		AND ${UNFINISHED_RELOCATION_SQL}
	WHERE ${services} AND relocation."machineId" IS NOT NULL
	UNION ALL
	SELECT placed_workload."machineId", ${PRECEDENCE.SERVICE}, placed_workload."createdAt",
		placed_volume.id IS NOT NULL
	FROM service placed_service
	JOIN workload placed_workload ON placed_workload."ownerKind" = '${WorkloadOwnerKind.SERVICE}'
		AND placed_workload."ownerId" = placed_service.id::text
		AND placed_workload."desiredState" <> '${WorkloadDesiredState.DESTROYED}'
	LEFT JOIN volume placed_volume ON placed_volume.id = placed_service."dataVolumeId"
	WHERE ${services} AND NOT ${movesAway('placed_workload."deploymentId"')}
		AND NOT ${displacedWorkloadSql('placed_workload')}
	UNION ALL
	SELECT placed_volume."homeMachineId", ${PRECEDENCE.DATA_VOLUME}, placed_volume."createdAt", TRUE
	FROM service placed_service
	JOIN volume placed_volume ON placed_volume.id = placed_service."dataVolumeId"
	WHERE ${services} AND NOT ${movesAway('NULL')} AND NOT ${DISPLACED_FROM_DATA_SQL}`;
}

function sandboxPlacesSql(environment: string): string {
	return `SELECT placed_workload."machineId", ${PRECEDENCE.SANDBOX}, placed_workload."createdAt", FALSE
	FROM sandbox placed_sandbox
	JOIN workload placed_workload ON placed_workload.id = placed_sandbox."workloadId"
		AND placed_workload."desiredState" <> '${WorkloadDesiredState.DESTROYED}'
	WHERE placed_sandbox."environmentId" = ${environment}.id AND placed_sandbox."joinEnvironmentNetwork"`;
}

function usableMachineSql(places: string, preferences: string): string {
	return `(SELECT place."machineId" FROM (${places}) place
		JOIN machine placed_machine ON placed_machine.id = place."machineId"
		WHERE placed_machine."withdrawnAt" IS NULL
			AND (NOT ${containerIsolationSql('placed_machine')} OR (${preferences}->>'allowContainerIsolation')::boolean)
			AND (placed_machine.state = '${MachineState.READY}'
				OR coalesce(placed_machine."lastHealthyAt", placed_machine."createdAt") >= transaction_timestamp()
					- make_interval(mins => CASE WHEN place."hasData" THEN ${LOST_MACHINE_RELOCATION.DATA_GRACE_MINUTES} ELSE ${LOST_MACHINE_RELOCATION.GRACE_MINUTES} END))
		ORDER BY place.precedence, place.since DESC, place."machineId"
		LIMIT 1)`;
}

export function environmentMachineSql(
	environment: string,
	counted = 'TRUE'
): string {
	const followers = `placed_service."environmentId" = ${environment}.id AND placed_service."deployTargetOverride" IS NULL AND ${counted}`;
	return `CASE WHEN ${environment}."deployTarget" = '${DeployTarget.MACHINE}' THEN ${environment}."machineId"
		ELSE ${usableMachineSql(
			`${servicePlacesSql(followers)}
	UNION ALL
	${sandboxPlacesSql(environment)}`,
			`${environment}.placement`
		)} END`;
}

export function serviceMachineSql(
	service: string,
	environment: string
): string {
	return `CASE WHEN ${service}."deployTargetOverride" IS NULL THEN ${environmentMachineSql(environment)}
		WHEN ${service}."deployTargetOverride" = '${DeployTarget.MACHINE}' THEN ${service}."machineId"
		ELSE ${usableMachineSql(
			servicePlacesSql(`placed_service.id = ${service}.id`),
			`COALESCE(${service}."placementOverride", ${environment}.placement)`
		)} END`;
}

const ENVIRONMENT_MACHINES_SQL = `SELECT environment.id, ${environmentMachineSql('environment')} AS "machineId"
	FROM environment
	WHERE environment.id = ANY(ARRAY[?]::uuid[])`;

const SERVICE_MACHINE_SQL = `SELECT ${serviceMachineSql('service', 'environment')} AS "machineId"
	FROM service
	JOIN environment ON environment.id = service."environmentId"
	WHERE service.id = ?`;

const MACHINE_AFTER_LEAVING_SQL = `SELECT CASE WHEN service."deployTargetOverride" IS NULL
		THEN ${environmentMachineSql('environment', 'placed_service.id <> ALL(leaving.ids)')} END AS "machineId"
	FROM service
	JOIN environment ON environment.id = service."environmentId"
	CROSS JOIN (SELECT ARRAY[?]::uuid[] AS ids) leaving
	WHERE service.id = ?`;

const SERVICES_ON_MACHINES_SQL = `SELECT service.id
	FROM service
	JOIN environment ON environment.id = service."environmentId"
	WHERE service."organizationId" = ?
		AND ${serviceMachineSql('service', 'environment')} = ANY(ARRAY[?]::uuid[])`;

export async function environmentMachines(
	manager: EntityManager,
	environmentIds: readonly string[]
): Promise<ReadonlyMap<string, string | null>> {
	if (environmentIds.length === 0) return new Map();
	const rows = await manager.execute<
		{ id: string; machineId: string | null }[]
	>(ENVIRONMENT_MACHINES_SQL, [[...environmentIds]]);
	return new Map(rows.map(({ id, machineId }) => [id, machineId]));
}

export async function environmentMachine(
	manager: EntityManager,
	environmentId: string
): Promise<string | null> {
	const machines = await environmentMachines(manager, [environmentId]);
	return machines.get(environmentId) ?? null;
}

export async function serviceMachine(
	manager: EntityManager,
	serviceId: string
): Promise<string | null> {
	const [row] = await manager.execute<{ machineId: string | null }[]>(
		SERVICE_MACHINE_SQL,
		[serviceId]
	);
	return row?.machineId ?? null;
}

export async function machineAfterLeaving(
	manager: EntityManager,
	serviceId: string,
	leavingServiceIds: readonly string[]
): Promise<string | null> {
	const [row] = await manager.execute<{ machineId: string | null }[]>(
		MACHINE_AFTER_LEAVING_SQL,
		[[...leavingServiceIds], serviceId]
	);
	return row?.machineId ?? null;
}

export async function servicesOnMachines(
	manager: EntityManager,
	organizationId: string,
	machineIds: readonly string[]
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		SERVICES_ON_MACHINES_SQL,
		[organizationId, [...machineIds]]
	);
	return rows.map(({ id }) => id);
}
