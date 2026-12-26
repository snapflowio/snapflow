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

export async function unplacedVolumeGiB(
	manager: EntityManager,
	volumeIds: readonly string[]
): Promise<number> {
	if (volumeIds.length === 0) return 0;
	const unplaced = await manager.find(
		Volume,
		{ id: { $in: [...volumeIds] }, homeMachineId: null },
		{ fields: ['sizeGiB'] }
	);
	return unplaced.reduce((total, { sizeGiB }) => total + sizeGiB, 0);
}
