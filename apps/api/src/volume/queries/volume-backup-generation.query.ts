/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { VolumeBackup } from '../entities/volume-backup.entity';

type MaximumGenerationRow = Pick<VolumeBackup, 'volumeId'> & {
	maximum: VolumeBackup['backupGeneration'];
};

export async function maximumBackupGenerations(
	manager: EntityManager,
	volumeIds: readonly string[]
): Promise<Map<string, number>> {
	const rows = await manager.execute<MaximumGenerationRow[]>(
		`SELECT "volumeId", MAX("backupGeneration")::integer AS maximum
		 FROM "volume_backup"
		 WHERE "volumeId" = ANY(ARRAY[?]::uuid[])
		 GROUP BY "volumeId"`,
		[[...volumeIds]]
	);
	return new Map(rows.map((row) => [row.volumeId, row.maximum]));
}
