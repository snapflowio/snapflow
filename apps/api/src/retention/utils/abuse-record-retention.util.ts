/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AbuseCase } from '../../abuse/entities/abuse-case.entity';
import { AbuseCaseActionRecord } from '../../abuse/entities/abuse-case-action.entity';
import { AbuseEvidence } from '../../abuse/entities/abuse-evidence.entity';
import { AbuseReport } from '../../abuse/entities/abuse-report.entity';
import { AbuseCaseStatus } from '../../abuse/enums/abuse-case-status.enum';
import { AbuseReportStatus } from '../../abuse/enums/abuse-report-status.enum';
import { SCRUBBED_PERSONAL_DATA } from '../constants/data-retention.constants';
import type {
	RetentionPeriods,
	RetentionScrubTarget,
	RetentionTarget,
} from '../types/retention-target.types';
import { olderThanDays } from './retention-sql.util';

const CLOSED_REPORT_STATUSES = [
	AbuseReportStatus.UNMATCHED,
	AbuseReportStatus.ACTIONED,
	AbuseReportStatus.NO_ACTION,
	AbuseReportStatus.REFERRED,
	AbuseReportStatus.CLOSED,
] as const;

const closedCaseOlderThanDays = (caseColumn: string): string =>
	`EXISTS (SELECT 1 FROM abuse_case closed_case
		WHERE closed_case.id = ${caseColumn}
		  AND closed_case.status = ?
		  AND ${olderThanDays('closed_case."resolvedAt"')})`;

const closedReportWhere = `target.status IN (${CLOSED_REPORT_STATUSES.map(() => '?').join(', ')})
	AND ${olderThanDays('target."updatedAt"')}
	AND (target."abuseCaseId" IS NULL OR ${closedCaseOlderThanDays('target."abuseCaseId"')})`;

export function abuseRecordPruneTargets(
	periods: RetentionPeriods
): RetentionTarget[] {
	return [
		{
			label: 'evidence of closed abuse cases',
			entity: AbuseEvidence,
			where: closedCaseOlderThanDays('target."abuseCaseId"'),
			bindings: [AbuseCaseStatus.RESOLVED, periods.abuseCaseDays],
		},
	];
}

export function abuseRecordScrubTargets(
	periods: RetentionPeriods
): RetentionScrubTarget[] {
	return [
		{
			label: 'closed abuse reports',
			entity: AbuseReport,
			where: `${closedReportWhere}
				AND target.description <> '${SCRUBBED_PERSONAL_DATA.ABUSE_REPORT_TEXT}'`,
			bindings: [
				...CLOSED_REPORT_STATUSES,
				periods.abuseCaseDays,
				AbuseCaseStatus.RESOLVED,
				periods.abuseCaseDays,
			],
			assignments: `description = '${SCRUBBED_PERSONAL_DATA.ABUSE_REPORT_TEXT}', url = NULL, hostname = NULL,
				"reporterName" = NULL, "reporterEmail" = NULL, "reporterUserId" = NULL, "reporterOrganizationId" = NULL,
				dmca = NULL, "ispComplaint" = NULL, "decisionNote" = NULL, "counterNotice" = NULL`,
		},
		{
			label: 'findings of closed abuse cases',
			entity: AbuseCase,
			where: `target.status = ? AND ${olderThanDays('target."resolvedAt"')}
				AND target.findings <> '{}'::jsonb`,
			bindings: [AbuseCaseStatus.RESOLVED, periods.abuseCaseDays],
			assignments: `findings = '{}'::jsonb`,
		},
		{
			label: 'action notes of closed abuse cases',
			entity: AbuseCaseActionRecord,
			where: `target.note IS NOT NULL AND ${closedCaseOlderThanDays('target."abuseCaseId"')}`,
			bindings: [AbuseCaseStatus.RESOLVED, periods.abuseCaseDays],
			assignments: 'note = NULL',
		},
	];
}
