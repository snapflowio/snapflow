/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { VolumeState } from '../enums/volume-state.enum';

const MACHINE_VOLUMES_SQL = `SELECT volume.id AS "volumeId"
	FROM volume
	WHERE volume.state <> ?
		AND (volume."homeMachineId" = ? OR volume."activeMachineId" = ?)
	UNION
	SELECT copy."volumeId"
	FROM stale_volume_copy copy
	WHERE copy."machineId" = ?
	ORDER BY "volumeId"`;

interface MachineVolumeRow {
	volumeId: string;
}

export async function machineVolumeIds(
	manager: EntityManager,
	machineId: string
): Promise<string[]> {
	const rows = await manager.execute<MachineVolumeRow[]>(MACHINE_VOLUMES_SQL, [
		VolumeState.DELETED,
		machineId,
		machineId,
		machineId,
	]);
	return rows.map(({ volumeId }) => volumeId);
}
