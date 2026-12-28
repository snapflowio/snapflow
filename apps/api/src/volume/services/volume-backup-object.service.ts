/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { objectSize } from '../../object-storage/utils/object-store.util';
import type { VolumeBackup } from '../entities/volume-backup.entity';
import type {
	StoredBackupObjects,
	StoredBackupSizes,
} from '../utils/volume-backup-object.util';
import { volumeBackupObjectKeys } from '../utils/volume-backup-object-key.util';

type StoredBackup = Pick<
	VolumeBackup,
	'organizationId' | 'volumeId' | 'artifactId'
>;

@Injectable()
export class VolumeBackupObjectService {
	constructor(private readonly objectStorage: ObjectStorageService) {}

	async stored(backup: StoredBackup): Promise<StoredBackupObjects> {
		const store = this.objectStorage.storage();
		const keys = volumeBackupObjectKeys(backup);
		const [packBytes, manifestBytes] = await Promise.all([
			objectSize(store, keys.pack),
			objectSize(store, keys.manifest),
		]);
		return { packBytes, manifestBytes };
	}

	async storedSizes(
		backups: readonly StoredBackup[]
	): Promise<StoredBackupSizes> {
		return new Map(
			await Promise.all(
				backups.map(
					async (backup) =>
						[backup.artifactId, await this.stored(backup)] as const
				)
			)
		);
	}
}
