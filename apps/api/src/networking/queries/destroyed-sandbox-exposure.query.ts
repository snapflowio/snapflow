/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SandboxDesiredState } from '../../sandbox/enums/sandbox-desired-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../enums/exposure-desired-state.enum';

const DESTROYED_SANDBOXES_WITH_LIVE_EXPOSURES_SQL = `SELECT DISTINCT exposure."sandboxId" AS "sandboxId"
	FROM "sandbox_exposure" exposure
	JOIN "sandbox" sandbox ON sandbox.id = exposure."sandboxId"
	WHERE sandbox."desiredState" = ?
		AND exposure."desiredState" NOT IN (?, ?)
	ORDER BY 1
	LIMIT ?`;

export async function destroyedSandboxesWithLiveExposures(
	manager: EntityManager,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ sandboxId: string }[]>(
		DESTROYED_SANDBOXES_WITH_LIVE_EXPOSURES_SQL,
		[
			SandboxDesiredState.DESTROYED,
			EXPOSURE_DESIRED_STATE.DELETING,
			EXPOSURE_DESIRED_STATE.DELETED,
			limit,
		]
	);
	return rows.map(({ sandboxId }) => sandboxId);
}
