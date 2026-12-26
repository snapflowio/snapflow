/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MACHINE_RELIABILITY_EVENT_KIND } from '../constants/machine-reliability.constants';

export async function edgeServedPlacementIds(
	manager: EntityManager,
	placementIds: readonly string[]
): Promise<Set<string>> {
	const rows = await manager.execute<{ placementId: string }[]>(
		`SELECT DISTINCT event."placementId" FROM machine_reliability_event event
		WHERE event."placementId" = ANY(ARRAY[?]::uuid[]) AND event."eventKind" = ?`,
		[placementIds, MACHINE_RELIABILITY_EVENT_KIND.EDGE_SERVED]
	);
	return new Set(rows.map(({ placementId }) => placementId));
}
