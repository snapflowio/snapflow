/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import type { Service } from '../../service/entities/service.entity';
import { Volume } from '../../volume/entities/volume.entity';
import {
	BACKUP_MINIMUM_UPLOAD_LIMIT_BYTES,
	BACKUP_UPLOAD_LIMIT_FACTOR,
} from '../constants/backup.constants';

export async function backupUploadLimit(
	manager: EntityManager,
	{ dataVolumeId }: Service
): Promise<number> {
	const volume =
		dataVolumeId && (await manager.findOne(Volume, { id: dataVolumeId }));
	return Math.max(
		BACKUP_MINIMUM_UPLOAD_LIMIT_BYTES,
		volume ? volume.sizeGiB * BYTES_PER_GIB * BACKUP_UPLOAD_LIMIT_FACTOR : 0
	);
}
