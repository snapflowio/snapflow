/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { SanctionsCaseStatus } from '../../settlement/enums/sanctions/sanctions-case-status.enum';
import { retiringVolumes } from '../../volume/queries/volume-retirement.query';
import { MACHINE_UNAVAILABLE_GRACE_MINUTES } from '../../workload/constants/workload.constants';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import type { Machine } from '../entities/machine.entity';
import type { MachineRevocation } from '../entities/machine-revocation.entity';
import {
	EVACUATION_STATES,
	MachineRevocationState,
} from '../enums/machine-revocation-state.enum';
import { MachineState } from '../enums/machine-state.enum';
import { lastHealthySql } from './lost-machine.query';

type RemainingWorkloadsRow = { total: number; diskGiB: string };

type MachineIdRow = Pick<Machine, 'id'>;

type RevocationToSettle = Pick<MachineRevocation, 'id' | 'machineId'>;

export interface EvacuationRemaining {
	workloads: number;
	volumes: number;
	bytes: bigint;
}

const SETTLED_MACHINE_STATES: readonly MachineState[] = [
	MachineState.READY,
	MachineState.REVOKED,
	MachineState.DECOMMISSIONED,
];

async function remainingWorkloads(
	manager: EntityManager,
	machineId: string
): Promise<RemainingWorkloadsRow> {
	const [row] = await manager.execute<RemainingWorkloadsRow[]>(
		`SELECT count(*)::int AS total, COALESCE(sum(workload.disk), 0)::bigint AS "diskGiB"
		FROM workload
		WHERE workload."machineId" = ? AND workload."desiredState" <> ?`,
		[machineId, WorkloadDesiredState.DESTROYED]
	);
	return row ?? { total: 0, diskGiB: '0' };
}

export async function evacuationRemaining(
	manager: EntityManager,
	machineId: string
): Promise<EvacuationRemaining> {
	const unsaved = (await retiringVolumes(manager, [machineId])).get(
		machineId
	) ?? { total: 0, sizeGiB: 0 };
	const workloads = await remainingWorkloads(manager, machineId);
	return {
		workloads: workloads.total,
		volumes: unsaved.total,
		bytes:
			(BigInt(workloads.diskGiB) + BigInt(unsaved.sizeGiB)) *
			BigInt(BYTES_PER_GIB),
	};
}

const SILENT_SQL = `machine.state <> ALL(ARRAY[?]::machine_state_enum[])
	AND ${lastHealthySql('machine')} < transaction_timestamp() - make_interval(secs => ?)`;

const SILENT_BINDINGS = [
	SETTLED_MACHINE_STATES,
	MACHINE_UNAVAILABLE_GRACE_MINUTES * SECONDS_PER_MINUTE,
] as const;

const REVOCATIONS_TO_SETTLE_SQL = `SELECT revocation.id, revocation."machineId"
	FROM machine_revocation revocation
	JOIN machine ON machine.id = revocation."machineId"
	WHERE (?::uuid IS NULL OR revocation.id > ?::uuid)
		AND (revocation.state = ANY(ARRAY[?]::varchar[])
			OR (revocation.state = ? AND (${SILENT_SQL} OR NOT EXISTS (
				SELECT 1 FROM sanctions_case
				WHERE sanctions_case."organizationId" = machine."organizationId" AND sanctions_case.status = ?
			))))
	ORDER BY revocation.id
	LIMIT ?`;

export function revocationsToSettle(
	manager: EntityManager,
	after: string | null,
	limit: number
): Promise<RevocationToSettle[]> {
	return manager.execute<RevocationToSettle[]>(REVOCATIONS_TO_SETTLE_SQL, [
		after,
		after,
		[...EVACUATION_STATES],
		MachineRevocationState.ERASE_ORDERED,
		...SILENT_BINDINGS,
		SanctionsCaseStatus.CONFIRMED,
		limit,
	]);
}

export async function machineSilent(
	manager: EntityManager,
	machineId: string
): Promise<boolean> {
	const rows = await manager.execute<MachineIdRow[]>(
		`SELECT machine.id FROM machine WHERE machine.id = ? AND ${SILENT_SQL}`,
		[machineId, ...SILENT_BINDINGS]
	);
	return rows.length > 0;
}
