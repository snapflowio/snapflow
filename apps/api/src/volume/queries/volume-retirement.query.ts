/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineState } from '../../machine/enums/machine-state.enum';
import {
	DETACHED_VOLUME_BACKUP,
	VOLUME_RETIREMENT_BACKUP,
} from '../constants/volume-backup.constants';
import type { Volume } from '../entities/volume.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';
import { FINAL_BACKUP_POSSIBLE_SQL } from './final-backup.query';

const DETACHED_DATA_UNSAVED_SQL = `NOT EXISTS (
		SELECT 1 FROM volume_backup backup
		WHERE backup."volumeId" = volume.id AND backup."workloadId" = volume.id
		  AND backup."attachmentGeneration" = volume."attachmentGeneration"
		  AND backup.state = ?
	)`;

const MACHINE_RETIRING_SQL = `(machine."withdrawnAt" > transaction_timestamp() - make_interval(days => ?)
	AND machine.state <> '${MachineState.REVOKED}')`;

const DETACHED_LONG_ENOUGH_SQL = `(volume."backupEnabled"
	AND volume."updatedAt" < transaction_timestamp() - make_interval(mins => ?)
	AND (volume."backupRetryAt" IS NULL OR volume."backupRetryAt" <= transaction_timestamp())
	AND NOT EXISTS (
		SELECT 1 FROM organization_funding funding
		WHERE funding."organizationId" = volume."organizationId"
		  AND funding."computeStoppedAt" IS NOT NULL
	))`;

const RECENTLY_FAILED_SQL = `EXISTS (
		SELECT 1 FROM volume_backup failed
		WHERE failed."volumeId" = volume.id AND failed."workloadId" = volume.id
		  AND failed.state = ?
		  AND failed."createdAt" > transaction_timestamp() - make_interval(mins => ?)
	)`;

const SETTLED_VOLUME_STATES: readonly VolumeState[] = [
	VolumeState.DELETED,
	VolumeState.RESTORE_FAILED,
];

type RetiringVolumeRow = { machineId: string; total: number; sizeGiB: string };

export interface RetiringVolumes {
	total: number;
	sizeGiB: number;
}

type AwaitingFinalBackupRow = { volumeId: string; machineId: string };

type OrganizationRow = Pick<Volume, 'organizationId'>;

export async function retiringVolumes(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<Map<string, RetiringVolumes>> {
	if (machineIds.length === 0) return new Map();
	const rows = await manager.execute<RetiringVolumeRow[]>(
		`SELECT volume."homeMachineId" AS "machineId", count(*)::int AS total,
			COALESCE(sum(volume."sizeGiB"), 0)::bigint AS "sizeGiB"
		FROM volume JOIN machine ON machine.id = volume."homeMachineId"
		WHERE volume."homeMachineId" = ANY(ARRAY[?]::uuid[])
		  AND volume.state <> ALL(ARRAY[?]::volume_state_enum[])
		  AND volume."organizationId" IS NOT NULL
		  AND ${DETACHED_DATA_UNSAVED_SQL} AND ${MACHINE_RETIRING_SQL}
		GROUP BY volume."homeMachineId"`,
		[
			machineIds,
			SETTLED_VOLUME_STATES,
			VolumeBackupState.COMPLETED,
			VOLUME_RETIREMENT_BACKUP.DEADLINE_DAYS,
		]
	);
	return new Map(
		rows.map(({ machineId, total, sizeGiB }) => [
			machineId,
			{ total, sizeGiB: Number(sizeGiB) },
		])
	);
}

export async function retiringVolumeCounts(
	manager: EntityManager,
	machineIds: readonly string[]
): Promise<Map<string, number>> {
	const retiring = await retiringVolumes(manager, machineIds);
	return new Map(
		[...retiring].map(([machineId, { total }]) => [machineId, total])
	);
}

export function volumesAwaitingFinalBackup(
	manager: EntityManager,
	limit: number
): Promise<AwaitingFinalBackupRow[]> {
	return manager.execute<AwaitingFinalBackupRow[]>(
		`SELECT volume.id AS "volumeId", machine.id AS "machineId"
		FROM machine JOIN volume ON volume."homeMachineId" = machine.id
		WHERE machine."sessionExpiresAt" > transaction_timestamp()
		  AND volume.state = ? AND volume."activeAttachmentId" IS NULL
		  AND volume."organizationId" IS NOT NULL
		  AND ((${DETACHED_DATA_UNSAVED_SQL}
		      AND (${MACHINE_RETIRING_SQL} OR ${DETACHED_LONG_ENOUGH_SQL}))
		    OR ${FINAL_BACKUP_POSSIBLE_SQL})
		  AND NOT ${RECENTLY_FAILED_SQL}
		ORDER BY volume.id ASC
		LIMIT ?`,
		[
			VolumeState.READY,
			VolumeBackupState.COMPLETED,
			VOLUME_RETIREMENT_BACKUP.DEADLINE_DAYS,
			DETACHED_VOLUME_BACKUP.DELAY_MINUTES,
			VolumeBackupState.ERROR,
			VOLUME_RETIREMENT_BACKUP.RETRY_MINUTES,
			limit,
		]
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
