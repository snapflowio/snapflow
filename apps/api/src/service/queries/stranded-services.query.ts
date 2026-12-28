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
import { serviceMachineSql } from '../../environment/queries/environment-machine.query';
import { sqlValueList } from '../../infra/database/utils/sql-value-list.util';
import { EVACUATION_STATES } from '../../machine/enums/machine-revocation-state.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import {
	lastHealthySql,
	lostMachineSql,
} from '../../machine/queries/lost-machine.query';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { backupTrailsMachineSql } from '../../volume/utils/backup-age.util';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { displacedWorkloadSql } from '../../workload/utils/state/displaced-workload.util';
import { LOST_MACHINE_RELOCATION } from '../constants/service.constants';
import { StrandedReason } from '../enums/stranded-reason.enum';

const LEAVING_MACHINE_RETRY_HOURS = 6;

const WAITING_FOR_MACHINE_STATES: readonly WorkloadState[] = [
	WorkloadState.MACHINE_UNAVAILABLE,
	WorkloadState.STOPPED,
];

const COPIED_VOLUME_STATES: readonly VolumeState[] = [
	VolumeState.RESTORING,
	VolumeState.RESTORE_FAILED,
];

const SINGLE_SERVICE_REASONS = [
	StrandedReason.DISPLACED,
	StrandedReason.APART,
] as const;

const APART_SQL = `(service."deployTargetOverride" IS NULL
	AND EXISTS (
		SELECT 1 FROM service sibling
		JOIN workload sibling_workload ON sibling_workload."ownerKind" = '${WorkloadOwnerKind.SERVICE}'
			AND sibling_workload."ownerId" = sibling.id::text
			AND sibling_workload."desiredState" <> '${WorkloadDesiredState.DESTROYED}'
		WHERE sibling."environmentId" = service."environmentId" AND sibling.id <> service.id
			AND sibling."deployTargetOverride" IS NULL
			AND sibling_workload."machineId" <> workload."machineId"
	)
	AND ${serviceMachineSql('service', 'environment')} <> workload."machineId")`;

const LEAVING_SQL = `(machine."withdrawnAt" IS NOT NULL OR (machine.draining AND input."leavesWhenDraining"))`;

const WANTED_SQL = `(workload."desiredState" = '${WorkloadDesiredState.STARTED}'
	OR (workload."desiredState" = '${WorkloadDesiredState.STOPPED}' AND workload."fundsStoppedAt" IS NULL))`;

const REASON_SQL = `CASE
	WHEN machine.state <> '${MachineState.READY}' THEN CASE
		WHEN workload.state IN (${sqlValueList(WAITING_FOR_MACHINE_STATES)})
			AND (workload."desiredState" = '${WorkloadDesiredState.STARTED}' OR ${displacedWorkloadSql('workload')}
				OR (${LEAVING_SQL} AND ${WANTED_SQL}))
			THEN '${StrandedReason.OFFLINE}' END
	WHEN workload.state IN (${sqlValueList([...WAITING_FOR_MACHINE_STATES, WorkloadState.STARTED])}) AND ${WANTED_SQL}
		THEN CASE
			WHEN ${LEAVING_SQL} THEN '${StrandedReason.LEAVING}'
			WHEN ${displacedWorkloadSql('workload')} THEN '${StrandedReason.DISPLACED}'
			WHEN ${APART_SQL} THEN '${StrandedReason.APART}'
		END
	END`;

function strandedServicesSql(services: string): string {
	return `stranded AS (
	SELECT DISTINCT ON (service.id) service.id, service."environmentId",
		service."deployTargetOverride" IS NOT NULL AS overridden, workload."machineId", workload."createdAt" AS "placedAt", found.reason,
		${lastHealthySql('machine')} AS "lastHealthyAt",
		EXISTS (
			SELECT 1 FROM machine_revocation
			WHERE machine_revocation."machineId" = machine.id
				AND machine_revocation.state IN (${sqlValueList(EVACUATION_STATES)})
		) AS evacuating,
		found.reason <> '${StrandedReason.OFFLINE}' OR CASE WHEN volume.id IS NULL
			THEN ${lostMachineSql('machine', LOST_MACHINE_RELOCATION.GRACE_MINUTES)}
			ELSE ${lostMachineSql('machine', LOST_MACHINE_RELOCATION.DATA_GRACE_MINUTES)} END AS due,
		found.reason <> '${StrandedReason.OFFLINE}' OR volume.id IS NULL
			OR volume."homeMachineId" IS DISTINCT FROM machine.id
			OR volume.state IN (${sqlValueList(COPIED_VOLUME_STATES)})
			OR (machine.state = '${MachineState.REVOKED}' AND volume."backupArtifactId" IS NOT NULL)
			OR NOT ${backupTrailsMachineSql('volume', 'machine', 'input."acceptedBackupLag"')} AS movable
	FROM input
	CROSS JOIN service
	JOIN environment ON environment.id = service."environmentId"
	JOIN workload ON workload."ownerKind" = '${WorkloadOwnerKind.SERVICE}' AND workload."ownerId" = service.id::text
	JOIN machine ON machine.id = workload."machineId"
	LEFT JOIN volume ON volume.id = service."dataVolumeId"
	CROSS JOIN LATERAL (SELECT ${REASON_SQL} AS reason) found
	WHERE COALESCE(service."deployTargetOverride", environment."deployTarget") = '${DeployTarget.AUTO}'
		AND workload."desiredState" <> '${WorkloadDesiredState.DESTROYED}'
		AND found.reason IS NOT NULL AND ${services}
	ORDER BY service.id, workload."createdAt" DESC
)`;
}

const INPUT_SQL = `input AS (SELECT ?::boolean AS "leavesWhenDraining", ?::integer AS "acceptedBackupLag")`;

const STRANDED_SERVICE_GROUPS_SQL = `WITH ${INPUT_SQL}, ${strandedServicesSql('TRUE')}, candidate AS (
	SELECT stranded.*,
		CASE stranded.reason
			WHEN '${StrandedReason.OFFLINE}' THEN EXISTS (
				SELECT 1 FROM deployment
				WHERE deployment."serviceId" = stranded.id AND deployment.kind = '${DeploymentKind.RELOCATE}'
					AND deployment."createdAt" > stranded."lastHealthyAt"
			)
			ELSE COALESCE((
				SELECT deployment.kind = '${DeploymentKind.RELOCATE}' AND deployment.status = '${DeploymentStatus.ERROR}'
				FROM deployment
				WHERE deployment."queueGroup" = stranded.id
				ORDER BY deployment."createdAt" DESC
				LIMIT 1
			), FALSE)
		END AS announced,
		EXISTS (
			SELECT 1 FROM deployment
			WHERE deployment."serviceId" = stranded.id
				AND (deployment.status IN (${sqlValueList([DeploymentStatus.QUEUED, DeploymentStatus.RUNNING])})
					OR (deployment.kind = '${DeploymentKind.RELOCATE}'
						AND NOT (deployment.status = '${DeploymentStatus.DONE}' AND deployment."createdAt" < stranded."placedAt")
						AND deployment."createdAt" > transaction_timestamp()
						- CASE WHEN stranded.reason = '${StrandedReason.LEAVING}' AND NOT stranded.evacuating THEN make_interval(hours => ${LEAVING_MACHINE_RETRY_HOURS})
							ELSE make_interval(mins => ${LOST_MACHINE_RELOCATION.RETRY_MINUTES}) END))
		) OR (stranded.reason = '${StrandedReason.APART}' AND EXISTS (
			SELECT 1 FROM deployment
			JOIN service sibling ON sibling.id = deployment."serviceId"
			WHERE sibling."environmentId" = stranded."environmentId" AND deployment.kind = '${DeploymentKind.RELOCATE}'
				AND deployment.status IN (${sqlValueList([DeploymentStatus.QUEUED, DeploymentStatus.RUNNING])})
		)) AS busy
	FROM stranded
)
SELECT min(candidate.id::text) AS id, candidate."machineId", candidate.reason,
	COALESCE(array_agg(candidate.id ORDER BY candidate.id) FILTER (WHERE candidate.movable), '{}') AS "serviceIds",
	COALESCE(array_agg(candidate.id ORDER BY candidate.id) FILTER (WHERE NOT candidate.movable AND NOT candidate.announced), '{}') AS "waitingServiceIds",
	bool_or(candidate.announced) AS announced
FROM candidate
GROUP BY candidate."machineId", candidate.reason,
	CASE WHEN candidate.overridden OR candidate.reason IN (${sqlValueList(SINGLE_SERVICE_REASONS)}) THEN candidate.id ELSE candidate."environmentId" END
HAVING bool_or(candidate.movable OR NOT candidate.announced) AND bool_and(candidate.due) AND NOT bool_or(candidate.busy)
	AND min(candidate.id::text) > ?
ORDER BY min(candidate.id::text)
LIMIT ?`;

const SERVICE_IS_STRANDED_SQL = `WITH ${INPUT_SQL}, ${strandedServicesSql('service.id = ?')}
SELECT EXISTS (SELECT 1 FROM stranded WHERE stranded.due AND stranded.movable) AS stranded`;

const BEFORE_EVERY_ID = '';

export interface StrandingPolicy {
	leavesWhenDraining: boolean;
	acceptedBackupLagSeconds: number;
}

export interface StrandedServiceGroup {
	id: string;
	machineId: string;
	reason: StrandedReason;
	serviceIds: string[];
	waitingServiceIds: string[];
	announced: boolean;
}

function policyBindings({
	leavesWhenDraining,
	acceptedBackupLagSeconds,
}: StrandingPolicy): [boolean, number] {
	return [leavesWhenDraining, acceptedBackupLagSeconds];
}

export function strandedServiceGroups(
	manager: EntityManager,
	policy: StrandingPolicy,
	after: string | null
): Promise<StrandedServiceGroup[]> {
	return manager.execute<StrandedServiceGroup[]>(STRANDED_SERVICE_GROUPS_SQL, [
		...policyBindings(policy),
		after ?? BEFORE_EVERY_ID,
		LOST_MACHINE_RELOCATION.BATCH_SIZE,
	]);
}

export async function isServiceStranded(
	manager: EntityManager,
	policy: StrandingPolicy,
	serviceId: string
): Promise<boolean> {
	const [row] = await manager.execute<{ stranded: boolean }[]>(
		SERVICE_IS_STRANDED_SQL,
		[...policyBindings(policy), serviceId]
	);
	return row?.stranded === true;
}

const INTERRUPTED_RELOCATIONS_SQL = `SELECT service.id
FROM service
JOIN environment ON environment.id = service."environmentId"
JOIN LATERAL (
	SELECT deployment.kind, deployment.status, deployment."createdAt"
	FROM deployment
	WHERE deployment."serviceId" = service.id AND deployment."queueGroup" IS NOT NULL
	ORDER BY deployment."createdAt" DESC
	LIMIT 1
) latest ON TRUE
WHERE latest.kind = ? AND latest.status = ?
	AND latest."createdAt" <= transaction_timestamp() - make_interval(mins => ?)
	AND COALESCE(service."deployTargetOverride", environment."deployTarget") = ?
	AND NOT EXISTS (
		SELECT 1 FROM workload
		WHERE workload."ownerKind" = ? AND workload."ownerId" = service.id::text
			AND workload."desiredState" <> ?
	)
	AND service.id::text > ?
ORDER BY service.id::text
LIMIT ?`;

export function interruptedRelocations(
	manager: EntityManager,
	after: string | null
): Promise<{ id: string }[]> {
	return manager.execute<{ id: string }[]>(INTERRUPTED_RELOCATIONS_SQL, [
		DeploymentKind.RELOCATE,
		DeploymentStatus.ERROR,
		LOST_MACHINE_RELOCATION.RETRY_MINUTES,
		DeployTarget.AUTO,
		WorkloadOwnerKind.SERVICE,
		WorkloadDesiredState.DESTROYED,
		after ?? BEFORE_EVERY_ID,
		LOST_MACHINE_RELOCATION.BATCH_SIZE,
	]);
}
