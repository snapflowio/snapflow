/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { WorkloadUsagePeriod } from '../entities/workload-usage-period.entity';

export type RotationCursor = Pick<WorkloadUsagePeriod, 'startAt' | 'id'>;

export type ExpiredUsagePeriod = Pick<
	WorkloadUsagePeriod,
	'id' | 'workloadId' | 'startAt'
>;

const EXPIRED_USAGE_PERIODS_SQL = `
	SELECT period.id, period."workloadId", period."startAt"
	FROM workload_usage_periods period
	JOIN placement_price price ON price.id = period."placementPriceId"
	WHERE period."endAt" IS NULL
	  AND (period."startAt" < ? OR price."endedAt" IS NOT NULL)
	  AND (?::timestamptz IS NULL OR (period."startAt", period.id) > (?::timestamptz, ?::uuid))
	ORDER BY period."startAt" ASC, period.id ASC
	LIMIT ?`;

export async function expiredUsagePeriods(
	manager: EntityManager,
	currentWindowStartedAt: Date,
	after: RotationCursor | null,
	limit: number
): Promise<ExpiredUsagePeriod[]> {
	const rows = await manager.execute<
		(Omit<ExpiredUsagePeriod, 'startAt'> & { startAt: Date | string })[]
	>(EXPIRED_USAGE_PERIODS_SQL, [
		currentWindowStartedAt,
		after?.startAt ?? null,
		after?.startAt ?? null,
		after?.id ?? null,
		limit,
	]);
	return rows.map((row) => ({ ...row, startAt: new Date(row.startAt) }));
}
