/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { HostDailyEarningDto } from '../../dto/payouts/host-daily-earnings.dto';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';

const UTC_DAY_SQL = `to_char(posting."postedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

export function hostDailyEarnings(
	manager: EntityManager,
	hostOrganizationId: string,
	from: Date
): Promise<HostDailyEarningDto[]> {
	return manager.execute<HostDailyEarningDto[]>(
		`SELECT ${UTC_DAY_SQL} AS date,
				COALESCE(SUM(allocation."amountMicroUsd"), 0)::text AS "earnedMicroUsd"
		 FROM earnings_allocation allocation
		 JOIN earnings_posting_item item ON item.id = allocation."postingItemId"
		 JOIN earnings_posting posting ON posting.id = item."postingId"
		 WHERE item."hostOrganizationId" = ? AND posting.status = ?
		   AND posting."postedAt" >= ?
		 GROUP BY ${UTC_DAY_SQL}
		 ORDER BY ${UTC_DAY_SQL} ASC`,
		[hostOrganizationId, EarningsPostingStatus.CONFIRMED, from]
	);
}
