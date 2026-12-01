/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { JobProjectionStatus } from '../../machine-job/enums/job-projection-status.enum';
import { BACKUP_JOB_TYPES } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { VOLUME_BACKUP_RETENTION } from '../constants/volume-backup.constants';
import type { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';

type VolumeRow = Pick<VolumeBackup, 'volumeId'>;
type ArtifactRow = Pick<VolumeBackup, 'artifactId'>;

const ORPHANED_PENDING = `backup.state = ? AND NOT EXISTS (
		SELECT 1 FROM job
		WHERE job."resourceType" = ? AND job."resourceId" = backup."sandboxId"::text
		  AND job."machineId" = backup."machineId"
		  AND job.type = ANY(ARRAY[?]::varchar[])
		  AND (job."completedAt" IS NULL OR job."projectionStatus" = ANY(ARRAY[?]::job_projection_status_enum[]))
	)`;

const UNSETTLED_PROJECTIONS: readonly JobProjectionStatus[] = [
	JobProjectionStatus.PENDING,
	JobProjectionStatus.PROCESSING,
];

function orphanedPendingParameters(): unknown[] {
	return [
		VolumeBackupState.PENDING,
		ResourceType.SANDBOX,
		BACKUP_JOB_TYPES,
		UNSETTLED_PROJECTIONS,
	];
}

export async function volumesWithPrunableBackups(
	manager: EntityManager
): Promise<VolumeRow[]> {
	return manager.execute<VolumeRow[]>(
		`SELECT backup."volumeId" AS "volumeId"
		FROM volume_backup backup JOIN volume ON volume.id = backup."volumeId"
		GROUP BY backup."volumeId", volume.state
		HAVING volume.state = ?
			OR count(*) FILTER (WHERE backup.state = ?) > 0
			OR count(*) FILTER (WHERE backup.state = ? AND backup."prunedAt" IS NULL) > ?
			OR count(*) FILTER (WHERE ${ORPHANED_PENDING}) > 0
		ORDER BY min(backup."createdAt") ASC
		LIMIT ?`,
		[
			VolumeState.DELETED,
			VolumeBackupState.ERROR,
			VolumeBackupState.COMPLETED,
			VOLUME_BACKUP_RETENTION.RETAINED_COMPLETED_BACKUPS,
			...orphanedPendingParameters(),
			VOLUME_BACKUP_RETENTION.VOLUME_BATCH_SIZE,
		]
	);
}

export async function orphanedPendingBackupIds(
	manager: EntityManager,
	volumeId: string
): Promise<string[]> {
	const rows = await manager.execute<ArtifactRow[]>(
		`SELECT backup."artifactId" AS "artifactId" FROM volume_backup backup
		WHERE backup."volumeId" = ? AND ${ORPHANED_PENDING}`,
		[volumeId, ...orphanedPendingParameters()]
	);
	return rows.map(({ artifactId }) => artifactId);
}
