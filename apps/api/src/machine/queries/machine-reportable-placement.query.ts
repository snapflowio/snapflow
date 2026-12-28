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
import type { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS } from '../constants/machine-usage.constants';
import type { MachineUsageReceipt } from '../entities/machine-usage-receipt.entity';

export type ReportablePlacementRow = Pick<
	WorkloadPlacement,
	'workloadId' | 'assignmentGeneration' | 'fencingToken'
> & {
	placementId: WorkloadPlacement['id'];
	placedAt: unknown;
	releasedAt: unknown;
	usageHeads: Pick<MachineUsageReceipt, 'generationId' | 'payloadDigest'>[];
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
			placement."workloadId" AS "workloadId",
			placement."assignmentGeneration" AS "assignmentGeneration",
			placement."fencingToken" AS "fencingToken",
			placement."placedAt" AS "placedAt",
			placement."releasedAt" AS "releasedAt",
			usage.heads AS "usageHeads"
		FROM "workload_placement" placement
		INNER JOIN "workload" ON workload.id = placement."workloadId"
		LEFT JOIN LATERAL (
			WITH RECURSIVE head AS (
				(
					SELECT receipt."generationId", receipt."payloadDigest"
					FROM "machine_usage_receipt" receipt
					WHERE receipt."machineId" = placement."machineId"
						AND receipt."placementId" = placement.id
					ORDER BY receipt."generationId" DESC, receipt."sequence" DESC
					LIMIT 1
				)
				UNION ALL
				SELECT next."generationId", next."payloadDigest"
				FROM head
				CROSS JOIN LATERAL (
					SELECT receipt."generationId", receipt."payloadDigest"
					FROM "machine_usage_receipt" receipt
					WHERE receipt."machineId" = placement."machineId"
						AND receipt."placementId" = placement.id
						AND receipt."generationId" < head."generationId"
					ORDER BY receipt."generationId" DESC, receipt."sequence" DESC
					LIMIT 1
				) next
			)
			SELECT coalesce(
				jsonb_agg(jsonb_build_object(
					'generationId', head."generationId",
					'payloadDigest', head."payloadDigest"
				)),
				'[]'::jsonb
			) AS heads
			FROM head
		) usage ON true
		WHERE placement."machineId" = ?
			AND (
				(placement."releasedAt" IS NULL AND (workload.pending = false OR workload.state = ?))
				OR placement."releasedAt" > transaction_timestamp() - (? * interval '1 millisecond')
			)
		${cursor ? CURSOR_PREDICATE : ''}
		ORDER BY placement."placedAt" ASC, placement.id ASC
		LIMIT ?`,
		[
			machineId,
			WorkloadState.CREATING,
			MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS,
			...cursorParameters,
			limit,
		]
	);
}
