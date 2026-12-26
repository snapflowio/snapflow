/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { REMOVED_VOLUME_STATES } from '../constants/volume.constants';
import type { StaleVolumeCopy } from '../entities/stale-volume-copy.entity';
import { VolumeState } from '../enums/volume-state.enum';

export const COPY_KEEPING_STATES: readonly VolumeState[] = [
	VolumeState.RESTORING,
	VolumeState.RESTORE_FAILED,
];

export type StaleVolumeCopyKey = Pick<
	StaleVolumeCopy,
	'volumeId' | 'machineId'
>;

export function dueStaleVolumeCopies(
	manager: EntityManager,
	limit: number
): Promise<StaleVolumeCopyKey[]> {
	return manager.execute<StaleVolumeCopyKey[]>(
		`SELECT copy."volumeId" AS "volumeId", copy."machineId" AS "machineId"
		FROM stale_volume_copy copy JOIN volume ON volume.id = copy."volumeId"
		JOIN machine ON machine.id = copy."machineId"
		WHERE copy."nextAttemptAt" <= transaction_timestamp()
		  AND volume.state <> ALL(ARRAY[?]::volume_state_enum[])
		  AND (NOT copy.kept OR machine.state = ? OR volume.state = ANY(ARRAY[?]::volume_state_enum[]))
		  AND NOT EXISTS (
			SELECT 1 FROM job
			WHERE job."resourceType" = ? AND job."resourceId" = copy."volumeId"::text
			  AND job."machineId" = copy."machineId" AND job."completedAt" IS NULL
		  )
		ORDER BY copy."nextAttemptAt", copy."volumeId", copy."machineId"
		LIMIT ?`,
		[
			COPY_KEEPING_STATES,
			MachineState.DECOMMISSIONED,
			REMOVED_VOLUME_STATES,
			ResourceType.VOLUME,
			limit,
		]
	);
}
