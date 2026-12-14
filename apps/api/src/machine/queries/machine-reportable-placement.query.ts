/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { TimestampIdCursor } from '../../common/utils/pagination/timestamp-id-cursor.util';
import type { SandboxPlacement } from '../../sandbox/entities/sandbox-placement.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS } from '../constants/machine-usage.constants';

export type ReportablePlacementRow = Pick<
	SandboxPlacement,
	'sandboxId' | 'assignmentGeneration' | 'fencingToken'
> & {
	placementId: SandboxPlacement['id'];
	placedAt: unknown;
	releasedAt: unknown;
};

const CURSOR_PREDICATE =
	'AND (placement."placedAt" > ? OR (placement."placedAt" = ? AND placement.id > ?))';

export function reportablePlacements(
	manager: EntityManager,
	machineId: string,
	cursor: TimestampIdCursor | null,
	limit: number
): Promise<ReportablePlacementRow[]> {
	const cursorParameters = cursor
		? [cursor.timestamp, cursor.timestamp, cursor.id]
		: [];
	return manager.execute<ReportablePlacementRow[]>(
		`SELECT
			placement.id AS "placementId",
			placement."sandboxId" AS "sandboxId",
			placement."assignmentGeneration" AS "assignmentGeneration",
			placement."fencingToken" AS "fencingToken",
			placement."placedAt" AS "placedAt",
			placement."releasedAt" AS "releasedAt"
		FROM "sandbox_placement" placement
		INNER JOIN "sandbox" sandbox ON sandbox.id = placement."sandboxId"
		WHERE placement."machineId" = ?
			AND (
				(placement."releasedAt" IS NULL AND (sandbox.pending = false OR sandbox.state = ?))
				OR placement."releasedAt" > transaction_timestamp() - (? * interval '1 millisecond')
			)
		${cursor ? CURSOR_PREDICATE : ''}
		ORDER BY placement."placedAt" ASC, placement.id ASC
		LIMIT ?`,
		[
			machineId,
			SandboxState.CREATING,
			MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS,
			...cursorParameters,
			limit,
		]
	);
}
