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
import { VolumeBackupState } from '../../volume/enums/volume-backup-state.enum';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import { FINAL_BACKUP_POSSIBLE_SQL } from '../../volume/queries/final-backup.query';
import { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import { WorkloadState } from '../enums/workload-state.enum';
import { STORAGE_FUNDED_SQL } from './storage-funding.query';

const DUE_VOLUME_BACKUPS_SQL = `SELECT volume.id AS "volumeId", workload.id AS "workloadId",
		workload."organizationId" AS "organizationId", workload."machineId" AS "machineId"
	FROM volume
	JOIN workload ON workload.id = volume."activeAttachmentId"::text
	JOIN machine ON machine.id = workload."machineId"
	WHERE volume.state = ?
	  AND (volume."backupRetryAt" IS NULL OR volume."backupRetryAt" <= transaction_timestamp())
	  AND (
	    (volume."backupEnabled"
	      AND ${STORAGE_FUNDED_SQL}
	      AND (
	        (workload.state = ? AND workload."desiredState" = ?
	          AND (volume."lastBackupAt" IS NULL OR volume."lastBackupAt" < ?))
	        OR (workload.state = ANY(ARRAY[?]::workload_state_enum[])
	          AND workload."daemonVersion" IS NOT NULL
	          AND NOT EXISTS (
	            SELECT 1 FROM volume_backup backup
	            WHERE backup."volumeId" = volume.id AND backup.state = ?
	              AND backup."createdAt" >= workload."stateChangedAt"
	          ))
	      ))
	    OR (workload.state = ANY(ARRAY[?]::workload_state_enum[]) AND ${FINAL_BACKUP_POSSIBLE_SQL})
	  )
	  AND workload."backupState" <> ALL(ARRAY[?]::workload_backupstate_enum[])
	  AND workload."machineId" = volume."activeMachineId"
	  AND machine.state = ?
	  AND NOT EXISTS (
	    SELECT 1 FROM job
	    WHERE job."resourceType" = ? AND job."resourceId" = workload.id
	      AND job.type = ANY(ARRAY[?]::varchar[]) AND ${LIVE_JOB_SQL}
	  )
	ORDER BY volume."lastBackupAt" ASC NULLS FIRST, volume.id ASC
	LIMIT ?`;

export interface DueVolumeBackupRow {
	volumeId: string;
	workloadId: string;
	organizationId: string;
	machineId: string;
}

const STOPPED_WORKLOAD_STATES: readonly WorkloadState[] = [
	WorkloadState.STOPPED,
	WorkloadState.ERROR,
];

const WORKLOAD_BACKUP_IN_FLIGHT: readonly BackupState[] = [
	BackupState.PENDING,
	BackupState.IN_PROGRESS,
];

export function dueVolumeBackups(
	manager: EntityManager,
	params: Readonly<{
		cutoff: Date;
		limit: number;
	}>
): Promise<DueVolumeBackupRow[]> {
	return manager.execute<DueVolumeBackupRow[]>(DUE_VOLUME_BACKUPS_SQL, [
		VolumeState.READY,
		WorkloadState.STARTED,
		WorkloadDesiredState.STARTED,
		params.cutoff,
		STOPPED_WORKLOAD_STATES,
		VolumeBackupState.COMPLETED,
		STOPPED_WORKLOAD_STATES,
		WORKLOAD_BACKUP_IN_FLIGHT,
		MachineState.READY,
		ResourceType.WORKLOAD,
		BACKUP_JOB_TYPES,
		UNSETTLED_JOB_PROJECTIONS,
		params.limit,
	]);
}
