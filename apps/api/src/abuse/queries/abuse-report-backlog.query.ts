/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import {
	ABUSE_REPORT_DUE_SOON_SECONDS,
	OPEN_REPORT_STATUSES,
} from '../constants/abuse-report.constants';

const BACKLOG_SQL = `
	SELECT category,
		count(*)::integer AS open,
		(count(*) FILTER (WHERE "dueAt" < now() AND "counterNoticeReceivedAt" IS NULL))::integer AS overdue,
		(count(*) FILTER (WHERE "dueAt" >= now() AND "dueAt" < now() + make_interval(secs => ?) AND "counterNoticeReceivedAt" IS NULL))::integer AS "dueSoon"
	FROM abuse_report
	WHERE status = ANY(ARRAY[?]::varchar[])
	GROUP BY category`;

export async function abuseReportBacklog(manager: EntityManager) {
	return manager.execute<
		{
			category: AbuseReportCategory;
			open: number;
			overdue: number;
			dueSoon: number;
		}[]
	>(BACKLOG_SQL, [ABUSE_REPORT_DUE_SOON_SECONDS, [...OPEN_REPORT_STATUSES]]);
}
