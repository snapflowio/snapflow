/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Volume } from '../entities/volume.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';

const LIVE_MACHINE_SQL = `machine."sessionExpiresAt" > transaction_timestamp()`;

const FINAL_BACKUP_SETTLED_SQL = `EXISTS (
		SELECT 1 FROM volume_backup backup
		WHERE backup."volumeId" = volume.id AND backup."sandboxId" = volume.id
		  AND backup."attachmentGeneration" = volume."attachmentGeneration"
		  AND backup.state = ANY(ARRAY[?]::volume_backup_state_enum[])
	)`;

const FINAL_BACKUP_SETTLED_STATES: readonly VolumeBackupState[] = [
	VolumeBackupState.COMPLETED,
	VolumeBackupState.ERROR,
];

const SETTLED_VOLUME_STATES: readonly VolumeState[] = [
	VolumeState.DELETED,
	VolumeState.ERROR,
];

type RetiringVolumeCountRow = { machineId: string; total: number };

type AwaitingFinalBackupRow = { volumeId: string; machineId: string };

type OrganizationRow = Pick<Volume, 'organizationId'>;

export async function retiringVolumeCounts(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<Map<string, number>> {
	if (machineIds.length === 0) return new Map();
	const rows = await manager.execute<RetiringVolumeCountRow[]>(
		`SELECT volume."homeMachineId" AS "machineId", count(*)::int AS total
		FROM volume JOIN machine ON machine.id = volume."homeMachineId"
		WHERE volume."homeMachineId" = ANY(ARRAY[?]::uuid[])
		  AND ${LIVE_MACHINE_SQL}
		  AND volume.state <> ALL(ARRAY[?]::volume_state_enum[])
		  AND volume."organizationId" IS NOT NULL
		  AND NOT ${FINAL_BACKUP_SETTLED_SQL}
		GROUP BY volume."homeMachineId"`,
		[machineIds, SETTLED_VOLUME_STATES, FINAL_BACKUP_SETTLED_STATES]
	);
	return new Map(rows.map((row) => [row.machineId, row.total]));
}

export function volumesAwaitingFinalBackup(
	manager: EntityManager,
	limit: number
): Promise<AwaitingFinalBackupRow[]> {
	return manager.execute<AwaitingFinalBackupRow[]>(
		`SELECT volume.id AS "volumeId", machine.id AS "machineId"
		FROM machine JOIN volume ON volume."homeMachineId" = machine.id
		WHERE machine."withdrawnAt" IS NOT NULL AND ${LIVE_MACHINE_SQL}
		  AND volume.state = ? AND volume."activeAttachmentId" IS NULL
		  AND volume."organizationId" IS NOT NULL
		  AND NOT ${FINAL_BACKUP_SETTLED_SQL}
		ORDER BY volume.id ASC
		LIMIT ?`,
		[VolumeState.READY, FINAL_BACKUP_SETTLED_STATES, limit]
	);
}

export async function retiredVolumeOrganizationIds(
	manager: EntityManager,
	machineId: string
): Promise<string[]> {
	const rows = await manager.execute<OrganizationRow[]>(
		`SELECT DISTINCT volume."organizationId" AS "organizationId" FROM volume
		WHERE volume."homeMachineId" = ? AND volume.state <> ?
		  AND volume."organizationId" IS NOT NULL`,
		[machineId, VolumeState.DELETED]
	);
	return rows.flatMap(({ organizationId }) =>
		organizationId ? [organizationId] : []
	);
}
