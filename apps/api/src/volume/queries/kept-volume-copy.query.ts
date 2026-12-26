/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { StaleVolumeCopy } from '../entities/stale-volume-copy.entity';

export async function machinesKeepingCopies(
	manager: EntityManager,
	volumeIds: readonly string[]
): Promise<string[]> {
	const copies = await manager.find(
		StaleVolumeCopy,
		{ volumeId: { $in: [...volumeIds] }, kept: true },
		{ fields: ['machineId'], disableIdentityMap: true }
	);
	return copies.map(({ machineId }) => machineId);
}
