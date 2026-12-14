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
import { BACKUP_JOB_TYPES } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import {
	LIVE_JOB_SQL,
	UNSETTLED_JOB_PROJECTIONS,
} from '../../machine-job/queries/job-liveness.query';
import { BackupState } from '../../volume/enums/backup-state.enum';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxState } from '../enums/sandbox-state.enum';

const DUE_VOLUME_BACKUPS_SQL = `SELECT volume.id AS "volumeId", sandbox.id AS "sandboxId",
		sandbox."organizationId" AS "organizationId", sandbox."machineId" AS "machineId"
	FROM volume
	JOIN sandbox ON sandbox.id = volume."activeAttachmentId"::text
	JOIN machine ON machine.id = sandbox."machineId"
	WHERE volume.state = ? AND volume."backupEnabled"
	  AND (volume."lastBackupAt" IS NULL OR volume."lastBackupAt" < ?)
	  AND sandbox.state = ? AND sandbox."desiredState" = ?
	  AND sandbox."backupState" <> ALL(ARRAY[?]::sandbox_backupstate_enum[])
	  AND sandbox."machineId" = volume."activeMachineId"
	  AND machine.state = ?
	  AND sandbox."organizationId"::text NOT IN (SELECT jsonb_array_elements_text(?::jsonb))
	  AND NOT EXISTS (
	    SELECT 1 FROM job
	    WHERE job."resourceType" = ? AND job."resourceId" = sandbox.id
	      AND job.type = ANY(ARRAY[?]::varchar[]) AND ${LIVE_JOB_SQL}
	  )
	ORDER BY volume."lastBackupAt" ASC NULLS FIRST, volume.id ASC
	LIMIT ?`;

export interface DueVolumeBackupRow {
	volumeId: string;
	sandboxId: string;
	organizationId: string;
	machineId: string;
}

const SANDBOX_BACKUP_IN_FLIGHT: readonly BackupState[] = [
	BackupState.PENDING,
	BackupState.IN_PROGRESS,
];

export function dueVolumeBackups(
	manager: EntityManager,
	params: Readonly<{
		cutoff: Date;
		organizationsAtCap: readonly string[];
		limit: number;
	}>
): Promise<DueVolumeBackupRow[]> {
	return manager.execute<DueVolumeBackupRow[]>(DUE_VOLUME_BACKUPS_SQL, [
		VolumeState.READY,
		params.cutoff,
		SandboxState.STARTED,
		SandboxDesiredState.STARTED,
		SANDBOX_BACKUP_IN_FLIGHT,
		MachineState.READY,
		JSON.stringify(params.organizationsAtCap),
		ResourceType.SANDBOX,
		BACKUP_JOB_TYPES,
		UNSETTLED_JOB_PROJECTIONS,
		params.limit,
	]);
}
