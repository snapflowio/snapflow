/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { GetMachineParams } from '../../machine/types/machine-scheduling.types';
import type { SqlFragment } from '../../marketplace/queries/machine-eligibility.query';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';

export type CpuWorkParams = Pick<
	GetMachineParams,
	'customerOrganizationId' | 'companions' | 'ownerKind' | 'ownerId'
>;

const NO_GPU_OFFERED_SQL = `NOT machine."gpuOffered"
	AND NOT EXISTS (SELECT 1 FROM workload renter WHERE renter."machineId" = machine.id
		AND renter.gpu > 0 AND renter."desiredState" = '${WorkloadDesiredState.STARTED}')`;

const CUSTOMER_ON_MACHINE_SQL = `EXISTS (SELECT 1 FROM workload resident WHERE resident."machineId" = machine.id
		AND resident."organizationId" = ? AND resident."desiredState" <> ?)
	OR EXISTS (SELECT 1 FROM volume resident_volume WHERE resident_volume."homeMachineId" = machine.id
		AND resident_volume."organizationId" = ? AND resident_volume.state <> ?)`;

const BUILDS_GPU_SERVICE_SQL =
	'EXISTS (SELECT 1 FROM service built WHERE built.id::text = ? AND built.gpu > 0)';

export function cpuWorkGate({
	customerOrganizationId,
	companions = [],
	ownerKind,
	ownerId,
}: CpuWorkParams): SqlFragment {
	if (companions.some(({ shape }) => shape.gpu > 0)) {
		return { sql: '', bindings: [] };
	}
	const alternatives: SqlFragment[] = [
		{ sql: NO_GPU_OFFERED_SQL, bindings: [] },
		{
			sql: CUSTOMER_ON_MACHINE_SQL,
			bindings: [
				customerOrganizationId,
				WorkloadDesiredState.DESTROYED,
				customerOrganizationId,
				VolumeState.DELETED,
			],
		},
	];
	if (ownerKind === WorkloadOwnerKind.BUILD && ownerId) {
		alternatives.push({ sql: BUILDS_GPU_SERVICE_SQL, bindings: [ownerId] });
	}
	return {
		sql: alternatives.map(({ sql }) => `(${sql})`).join(' OR '),
		bindings: alternatives.flatMap(({ bindings }) => bindings),
	};
}

export async function takesCpuWork(
	manager: EntityManager,
	params: CpuWorkParams,
	machineId: string
): Promise<boolean> {
	const gate = cpuWorkGate(params);
	if (gate.sql.length === 0) return true;
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT machine.id FROM machine WHERE machine.id = ? AND (${gate.sql})`,
		[machineId, ...gate.bindings]
	);
	return rows.length > 0;
}
