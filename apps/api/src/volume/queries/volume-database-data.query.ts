/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Volume } from '../entities/volume.entity';
import type { VolumeDatabaseData } from '../schemas/volume-database-data.schema';

export async function volumeDatabaseData(
	manager: EntityManager,
	volumeId: string | null
): Promise<VolumeDatabaseData | null> {
	if (!volumeId) return null;
	const { databaseData } = await manager.findOneOrFail(Volume, {
		id: volumeId,
	});
	return databaseData;
}
