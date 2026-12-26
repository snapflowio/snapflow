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
import { RENTER_LISTING_SQL } from '../utils/listings/listing-offer.util';

const IDLE_CANDIDATES_SQL = `SELECT machine.id FROM machine
	JOIN machine_listing listing ON listing."machineId" = machine.id
	WHERE machine.state = ?
	  AND ${RENTER_LISTING_SQL.sql}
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
		...RENTER_LISTING_SQL.bindings,
		params.listedForDays,
		params.after,
		params.after,
		params.limit,
	]);
	return rows.map(({ id }) => id);
}
