/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { VOLUME_BACKUP_RETENTION } from '../constants/volume-backup.constants';
import type { VolumeBackup } from '../entities/volume-backup.entity';
import { VolumeBackupState } from '../enums/volume-backup-state.enum';
import { VolumeState } from '../enums/volume-state.enum';

type VolumeRow = Pick<VolumeBackup, 'volumeId'>;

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
		LIMIT ?`,
		[
			VolumeState.DELETED,
			VolumeBackupState.ERROR,
			VolumeBackupState.COMPLETED,
			VOLUME_BACKUP_RETENTION.RETAINED_COMPLETED_BACKUPS,
			VOLUME_BACKUP_RETENTION.VOLUME_BATCH_SIZE,
		]
	);
}
