/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import { MACHINE_HEALTH_STALE_THRESHOLD_MS } from '../../machine/constants/machine.constants';
import {
	EARLY_FAILURE_WINDOW_MILLISECONDS,
	USAGE_RECONCILIATION,
} from '../../usage/constants/usage-accounting.constants';
import type { WorkloadUsagePeriod } from '../../usage/entities/workload-usage-period.entity';
import { EarlySessionFailure } from '../entities/early-session-failure.entity';

export type SessionPeriod = Pick<
	WorkloadUsagePeriod,
	| 'workloadId'
	| 'placementId'
	| 'assignmentGeneration'
	| 'startAt'
	| 'runningSince'
>;

type StartedPeriod = Pick<
	SessionPeriod,
	'placementId' | 'assignmentGeneration' | 'startAt'
>;

export async function earlyFailedPeriods<Period extends StartedPeriod>(
	manager: EntityManager,
	periods: readonly Period[]
): Promise<Set<Period>> {
	if (periods.length === 0) return new Set();
	const failures = await manager.find(
		EarlySessionFailure,
		{
			placementId: {
				$in: [...new Set(periods.map((each) => each.placementId))],
			},
		},
		{
			fields: [
				'placementId',
				'assignmentGeneration',
				'sessionStartedAt',
				'lastHealthyAt',
			],
			disableIdentityMap: true,
		}
	);
	const byPlacement = Map.groupBy(failures, ({ placementId }) => placementId);
	return new Set(
		periods.filter(({ placementId, assignmentGeneration, startAt }) =>
			byPlacement
				.get(placementId)
				?.some(
					(failure) =>
						failure.assignmentGeneration === assignmentGeneration &&
						failure.sessionStartedAt <= startAt &&
						failure.lastHealthyAt >= startAt
				)
		)
	);
}

interface OpenEarlyFailure {
	id: string;
	runningSince: string;
}

export function openEarlyFailures(manager: EntityManager) {
	return keysetRows<OpenEarlyFailure, OpenEarlyFailure>({
		limit: USAGE_RECONCILIATION.BATCH_SIZE,
		load: (after, limit) => openEarlyFailurePage(manager, after, limit),
		keyOf: (failure) => failure,
	});
}

function openEarlyFailurePage(
	manager: EntityManager,
	after: OpenEarlyFailure | null,
	limit: number
): Promise<OpenEarlyFailure[]> {
	return manager.execute<OpenEarlyFailure[]>(
		`SELECT period.id, period."runningSince"::text AS "runningSince"
		 FROM workload_usage_periods period
		 JOIN machine ON machine.id = period."machineId"
		 WHERE period."endAt" IS NULL
		   AND period."runningSince" IS NOT NULL
		   AND machine."lastHealthyAt" IS NOT NULL
		   AND GREATEST(machine."lastHealthyAt", machine."sessionExpiresAt") < now() - make_interval(secs => ? / 1000.0)
		   AND machine."lastHealthyAt" < period."runningSince" + make_interval(secs => ? / 1000.0)
		   AND NOT EXISTS (
			SELECT 1 FROM early_session_failure failure
			WHERE failure."placementId" = period."placementId"
			  AND failure."assignmentGeneration" = period."assignmentGeneration"
			  AND failure."sessionStartedAt" = period."runningSince"
		   )
		   ${after ? 'AND (period."runningSince", period.id) > (?::timestamptz, ?::uuid)' : ''}
		 ORDER BY period."runningSince", period.id
		 LIMIT ?`,
		[
			MACHINE_HEALTH_STALE_THRESHOLD_MS,
			EARLY_FAILURE_WINDOW_MILLISECONDS,
			...(after ? [after.runningSince, after.id] : []),
			limit,
		]
	);
}
