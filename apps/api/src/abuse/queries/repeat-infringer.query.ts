/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import { REPEAT_INFRINGER_POLICY } from '../constants/abuse.constants';
import { UPHELD_REPORT_STATUSES } from '../constants/abuse-report.constants';
import { AbuseAppealDecision } from '../enums/abuse-appeal-decision.enum';

const UPHELD_COPYRIGHT_NOTICES_SQL = `
	SELECT count(*)::integer AS count
	FROM abuse_report report
	WHERE report."organizationId" = ?
	  AND report.category = ?
	  AND report.dmca IS NOT NULL
	  AND report.status = ANY(ARRAY[?]::varchar[])
	  AND report."decidedAt" >= now() - make_interval(months => ?)
	  AND report."restoredAt" IS NULL
	  AND NOT EXISTS (
		SELECT 1 FROM abuse_appeal appeal
		WHERE appeal."abuseCaseId" = report."abuseCaseId"
		  AND appeal.decision = ?
	  )`;

export async function upheldCopyrightNotices(
	manager: EntityManager,
	organizationId: string
): Promise<number> {
	const [row] = await manager.execute<{ count: number }[]>(
		UPHELD_COPYRIGHT_NOTICES_SQL,
		[
			organizationId,
			AbuseReportCategory.COPYRIGHT,
			[...UPHELD_REPORT_STATUSES],
			REPEAT_INFRINGER_POLICY.windowMonths,
			AbuseAppealDecision.GRANTED,
		]
	);
	return row?.count ?? 0;
}
