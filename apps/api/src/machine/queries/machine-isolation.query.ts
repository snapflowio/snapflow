/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MACHINE_ASSESSMENT_REASON } from '../../billing/constants/machine-trust.constants';
import {
	MACHINE_QUALIFICATION_CHECK,
	MACHINE_QUALIFICATION_STATE,
} from '../constants/machine-qualification.constants';
import { MachineHypervisorKind } from '../enums/machine-hypervisor-kind.enum';

const REQUESTED_PROBE = JSON.stringify([
	MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE,
]);

const PASSED_PROBE = JSON.stringify([
	{ checkId: MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE, passed: true },
]);

const PROBE_PASSED_SQL = `probe_evidence."checkResults" @> '${PASSED_PROBE}'::jsonb`;

const PROBE_REASON_SQL = `(SELECT result->>'reasonCode'
			FROM jsonb_array_elements(probe_evidence."checkResults") result
			WHERE result->>'checkId' = '${MACHINE_QUALIFICATION_CHECK.ISOLATION_PROBE}')`;

function currentProbeSql(machineAlias: string, column: string): string {
	return `(SELECT ${column}
		FROM machine_qualification_challenge probe
		JOIN machine_qualification_evidence probe_evidence ON probe_evidence."challengeId" = probe.id
		WHERE probe."machineId" = ${machineAlias}.id
			AND probe.state = '${MACHINE_QUALIFICATION_STATE.ACCEPTED}'
			AND probe."requestedCheckIds" @> '${REQUESTED_PROBE}'::jsonb
			AND probe."machineKeyId" = ${machineAlias}."identityKeyId"
			AND probe."releaseDigest" = ${machineAlias}."runtimeCapabilities"->>'machineReleaseDigest'
			AND probe."hypervisorVersion" = ${machineAlias}."runtimeCapabilities"->>'hypervisorVersion'
		ORDER BY probe."completedAt" DESC
		LIMIT 1)`;
}

export function isolationProvenSql(machineAlias: string): string {
	return `(${machineAlias}."runtimeCapabilities"->>'hypervisorKind' = '${MachineHypervisorKind.KVM}'
		OR COALESCE(${currentProbeSql(machineAlias, PROBE_PASSED_SQL)}, false))`;
}

const ISOLATION_STANDING_SQL = `SELECT ${isolationProvenSql('machine')} AS proven,
		${currentProbeSql('machine', PROBE_REASON_SQL)} AS "probeReason"
	FROM machine WHERE machine.id = ?`;

interface IsolationStandingRow {
	proven: boolean | null;
	probeReason: string | null;
}

export interface IsolationHold {
	reason: string;
	blockedBy: string | null;
}

export async function isolationHold(
	manager: EntityManager,
	machineId: string
): Promise<IsolationHold | null> {
	const [row] = await manager.execute<IsolationStandingRow[]>(
		ISOLATION_STANDING_SQL,
		[machineId]
	);
	if (row?.proven) return null;
	const blockedBy = row?.probeReason ?? null;
	return {
		reason: blockedBy
			? MACHINE_ASSESSMENT_REASON.ISOLATION_PROBE_FAILED
			: MACHINE_ASSESSMENT_REASON.ISOLATION_PROBE_REQUIRED,
		blockedBy,
	};
}
