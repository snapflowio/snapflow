/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { VOLUME_BACKUP_JOB_TYPES } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import {
	LIVE_JOB_SQL,
	UNSETTLED_JOB_PROJECTIONS,
} from '../../machine-job/queries/job-liveness.query';
import { UPLOAD_CREDENTIAL_LIFETIME_SECONDS } from '../../object-storage/constants/object-storage-credential.constants';
import { VOLUME_BACKUP_RETENTION } from '../constants/volume-backup.constants';
import type { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';

type VolumeRow = Pick<VolumeBackup, 'volumeId'>;
type ArtifactRow = Pick<VolumeBackup, 'artifactId'>;

const ORPHANED_PENDING = `backup.state = ? AND NOT EXISTS (
		SELECT 1 FROM job
		WHERE job."resourceType" = ANY(ARRAY[?]::job_resourcetype_enum[])
		  AND job."resourceId" = backup."workloadId"::text
		  AND job."machineId" = backup."machineId"
		  AND job.type = ANY(ARRAY[?]::varchar[])
		  AND ${LIVE_JOB_SQL}
	)`;

const UPLOAD_CLOSED = `coalesce(backup."completedAt", backup."updatedAt") <= transaction_timestamp() - make_interval(secs => ?)`;

function orphanedPendingParameters(): unknown[] {
	return [
		VolumeBackupState.PENDING,
		[ResourceType.WORKLOAD, ResourceType.VOLUME],
		VOLUME_BACKUP_JOB_TYPES,
		UNSETTLED_JOB_PROJECTIONS,
	];
}

export async function volumesWithPrunableBackups(
	manager: EntityManager
): Promise<VolumeRow[]> {
	return manager.execute<VolumeRow[]>(
		`SELECT backup."volumeId" AS "volumeId"
		FROM volume_backup backup JOIN volume ON volume.id = backup."volumeId"
		GROUP BY backup."volumeId", volume.state
		HAVING (volume.state = ? AND count(*) FILTER (WHERE backup.state <> ? OR ${UPLOAD_CLOSED}) > 0)
			OR count(*) FILTER (WHERE backup.state = ? AND ${UPLOAD_CLOSED}) > 0
			OR count(*) FILTER (WHERE backup.state = ? AND backup."prunedAt" IS NULL) > ?
			OR count(*) FILTER (WHERE ${ORPHANED_PENDING}) > 0
		ORDER BY min(backup."createdAt") ASC
		LIMIT ?`,
		[
			VolumeState.DELETED,
			VolumeBackupState.ERROR,
			UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK,
			VolumeBackupState.ERROR,
			UPLOAD_CREDENTIAL_LIFETIME_SECONDS.VOLUME_BACKUP_PACK,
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
