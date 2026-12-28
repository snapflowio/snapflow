/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { PartyDelta } from '../../types/sanctions.types';
import type { NameCandidatePattern } from '../../utils/sanctions/name-candidate.util';

export async function sanctionedPartyCandidateIds(
	manager: EntityManager,
	patterns: readonly NameCandidatePattern[],
	delta?: PartyDelta
): Promise<string[]> {
	if (patterns.length === 0) return [];
	const filters = [
		...(delta ? ['party.source = ?'] : []),
		...(delta?.changedAfter ? ['party."updatedAt" > ?'] : []),
	].map((filter) => `AND ${filter}`);
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT DISTINCT matched.id
		 FROM (
		   SELECT party.id
		   FROM jsonb_to_recordset(?::jsonb)
		     AS pattern("group" integer, part integer, needed integer, value text)
		   JOIN "sanctioned_party" party
		     ON party."searchText" LIKE pattern.value ${filters.join(' ')}
		   GROUP BY party.id, pattern."group", pattern.needed
		   HAVING count(DISTINCT pattern.part) >= pattern.needed
		 ) matched
		 ORDER BY matched.id`,
		[
			JSON.stringify(patterns),
			...(delta ? [delta.source] : []),
			...(delta?.changedAfter ? [delta.changedAfter] : []),
		]
	);
	return rows.map(({ id }) => id);
}
