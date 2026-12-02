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
import type { Job } from '../../machine-job/entities/job.entity';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { JobType } from '../../machine-job/enums/job-type.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';

const STALE_VOLUME_COPIES_SQL = `SELECT holder."machineId" AS "machineId" FROM (
		SELECT backup."machineId" FROM volume_backup backup WHERE backup."volumeId" = ?
		UNION
		SELECT restored."machineId" FROM job restored
		WHERE restored."resourceType" = ? AND restored."resourceId" = ?
		  AND restored.type = ? AND restored.status = ?
	) holder
	JOIN machine ON machine.id = holder."machineId"
	WHERE holder."machineId" <> ? AND machine.state <> ?
	  AND NOT EXISTS (
	    SELECT 1 FROM job cleanup
	    WHERE cleanup."resourceType" = ? AND cleanup."resourceId" = ?
	      AND cleanup."machineId" = holder."machineId"
	      AND (cleanup."completedAt" IS NULL OR (
	        cleanup.type = ? AND cleanup.status = ? AND cleanup."createdAt" > COALESCE((
	          SELECT max(latest."completedAt") FROM job latest
	          WHERE latest."resourceType" = ? AND latest."resourceId" = ?
	            AND latest."machineId" = holder."machineId"
	            AND latest.type = ? AND latest.status = ?
	        ), '-infinity'::timestamptz)
	      ))
	  )`;

type MachineRow = Pick<Job, 'machineId'>;

export async function staleVolumeCopyMachineIds(
	manager: EntityManager,
	volumeId: string,
	homeMachineId: string
): Promise<string[]> {
	const restored = [
		ResourceType.VOLUME,
		volumeId,
		JobType.RESTORE_VOLUME,
		JobStatus.COMPLETED,
	];
	const rows = await manager.execute<MachineRow[]>(STALE_VOLUME_COPIES_SQL, [
		volumeId,
		...restored,
		homeMachineId,
		MachineState.DECOMMISSIONED,
		ResourceType.VOLUME,
		volumeId,
		JobType.DELETE_VOLUME,
		JobStatus.COMPLETED,
		...restored,
	]);
	return rows.map(({ machineId }) => machineId);
}
