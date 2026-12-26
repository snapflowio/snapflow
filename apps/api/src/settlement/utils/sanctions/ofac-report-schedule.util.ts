/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	OFAC_ANNUAL_REPORT,
	OFAC_REPORT_ALERT_LEAD_BUSINESS_DAYS,
	OFAC_REPORT_DUE_BUSINESS_DAYS,
	OFAC_REPORT_OVERDUE_ALERT,
} from '../../constants/sanctions.constants';
import { addBusinessDays } from './business-time.util';

export function reportDueAt(triggeredAt: Date): Date {
	return addBusinessDays(triggeredAt, OFAC_REPORT_DUE_BUSINESS_DAYS);
}

export interface ReportAlert {
	readonly stage: string;
	readonly overdue: boolean;
}

export function reportAlertDue(dueAt: Date, now: Date): ReportAlert | null {
	if (now >= dueAt) {
		return { stage: OFAC_REPORT_OVERDUE_ALERT.STAGE, overdue: true };
	}
	const reached = OFAC_REPORT_ALERT_LEAD_BUSINESS_DAYS.filter(
		(days) => addBusinessDays(now, days) >= dueAt
	).length;
	if (reached === 0) return null;
	return { stage: String(reached), overdue: false };
}

export function annualReportDates(year: number): { asOf: Date; dueAt: Date } {
	return {
		asOf: new Date(
			Date.UTC(
				year,
				OFAC_ANNUAL_REPORT.AS_OF_MONTH_INDEX,
				OFAC_ANNUAL_REPORT.AS_OF_DAY
			)
		),
		dueAt: new Date(
			Date.UTC(
				year,
				OFAC_ANNUAL_REPORT.DUE_MONTH_INDEX,
				OFAC_ANNUAL_REPORT.DUE_DAY
			)
		),
	};
}
