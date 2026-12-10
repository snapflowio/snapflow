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

const IDLE_CANDIDATES_SQL = `SELECT machine.id FROM machine
	WHERE machine.state = ?
	  AND machine."listedSince" < now() - make_interval(days => ?)
	  AND (?::uuid IS NULL OR machine.id > ?::uuid)
	ORDER BY machine.id LIMIT ?`;

export async function publicListedMachineIds(
	manager: EntityManager,
	params: Readonly<{
		listedForDays: number;
		after: string | null;
		limit: number;
	}>
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(IDLE_CANDIDATES_SQL, [
		MachineState.READY,
		params.listedForDays,
		params.after,
		params.after,
		params.limit,
	]);
	return rows.map(({ id }) => id);
}
