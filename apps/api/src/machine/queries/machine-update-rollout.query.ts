/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MachineState } from '../enums/machine-state.enum';

const LISTED_FAILED_MACHINES = 10;

export interface MachineUpdateRollout {
	fleetMachines: number;
	updatingMachines: number;
	failedMachines: number;
	failedMachineIds: string[];
}

export interface MachineUpdateRolloutCandidate {
	machineId: string;
	releaseVersion: string;
	grantedSince: Date;
	now: Date;
}

export async function machineUpdateRollout(
	manager: EntityManager,
	{
		machineId,
		releaseVersion,
		grantedSince,
		now,
	}: MachineUpdateRolloutCandidate
): Promise<MachineUpdateRollout> {
	const [rollout] = await manager.execute<MachineUpdateRollout[]>(
		`WITH fleet AS (
			SELECT id, "updateSlotGrantedAt",
				"sessionExpiresAt" > ? AS connected,
				id <> ? AND "updateStatus"->>'failedVersion' = ? AS failed
			FROM machine
			WHERE state <> ?
		)
		SELECT count(*) FILTER (WHERE connected)::int AS "fleetMachines",
			count(*) FILTER (
				WHERE id <> ? AND "updateSlotGrantedAt" > ?
			)::int AS "updatingMachines",
			count(*) FILTER (WHERE connected AND failed)::int AS "failedMachines",
			COALESCE(
				(array_agg(id ORDER BY id) FILTER (WHERE connected AND failed))[1:${LISTED_FAILED_MACHINES}],
				'{}'
			) AS "failedMachineIds"
		FROM fleet`,
		[
			now,
			machineId,
			releaseVersion,
			MachineState.DECOMMISSIONED,
			machineId,
			grantedSince,
		]
	);
	return rollout;
}
