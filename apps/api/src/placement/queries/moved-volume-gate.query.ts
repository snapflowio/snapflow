/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { WorkloadRequirements } from '../../machine/types/machine-scheduling.types';
import { containerIsolationSql } from '../../machine/utils/machine-tenancy.util';
import type { SqlFragment } from '../../marketplace/queries/machine-eligibility.query';

export type MovedVolumeParams = Pick<
	WorkloadRequirements,
	'movedVolumeIds' | 'restoredBackupIds'
>;

const VIRTUAL_MACHINE_SQL = `NOT ${containerIsolationSql('machine')}`;

const VOLUME_STAYS_SQL = `NOT EXISTS (
	SELECT 1 FROM volume
	WHERE volume.id = ANY(ARRAY[?]::uuid[]) AND volume."homeMachineId" IS DISTINCT FROM machine.id)`;

const WROTE_BACKUPS_SQL = `NOT EXISTS (
	SELECT 1 FROM unnest(ARRAY[?]::uuid[]) AS restored("artifactId")
	WHERE NOT EXISTS (
		SELECT 1 FROM volume_backup backup
		WHERE backup."artifactId" = restored."artifactId"
			AND backup."machineId" = machine.id AND backup."hostMounted"))`;

export function movedVolumeGates({
	movedVolumeIds = [],
	restoredBackupIds = [],
}: MovedVolumeParams): SqlFragment[] {
	const gates: SqlFragment[] = [];
	if (movedVolumeIds.length > 0) {
		gates.push({
			sql: `${VIRTUAL_MACHINE_SQL} OR ${VOLUME_STAYS_SQL}`,
			bindings: [[...movedVolumeIds]],
		});
	}
	if (restoredBackupIds.length > 0) {
		gates.push({
			sql: `${VIRTUAL_MACHINE_SQL} OR ${WROTE_BACKUPS_SQL}`,
			bindings: [[...restoredBackupIds]],
		});
	}
	return gates;
}

export async function takesMovedVolumes(
	manager: EntityManager,
	params: MovedVolumeParams,
	machineId: string
): Promise<boolean> {
	const gates = movedVolumeGates(params);
	if (gates.length === 0) return true;
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT machine.id FROM machine WHERE machine.id = ? AND ${gates
			.map(({ sql }) => `(${sql})`)
			.join(' AND ')}`,
		[machineId, ...gates.flatMap(({ bindings }) => bindings)]
	);
	return rows.length > 0;
}
