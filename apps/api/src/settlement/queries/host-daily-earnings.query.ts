/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { HostDailyEarningDto } from '../dto/host-daily-earnings.dto';

const UTC_DAY_SQL = `to_char(line."periodEnd" AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

export function hostDailyEarnings(
	manager: EntityManager,
	hostOrganizationId: string,
	from: Date
): Promise<HostDailyEarningDto[]> {
	return manager.execute<HostDailyEarningDto[]>(
		`SELECT ${UTC_DAY_SQL} AS date,
				COALESCE(SUM(line."hostMicroUsd"), 0)::text AS "earnedMicroUsd"
		 FROM "billing_line_item" line
		 WHERE line."hostOrganizationId" = ? AND line."periodEnd" >= ?
		 GROUP BY ${UTC_DAY_SQL}
		 ORDER BY ${UTC_DAY_SQL} ASC`,
		[hostOrganizationId, from]
	);
}
