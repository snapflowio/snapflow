/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { AbuseReportCategory } from '@snapflow/schemas/abuse/enums/abuse-report-category.enum';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { AbuseReportStatus } from '../enums/abuse-report-status.enum';
import type { AbuseResponseTarget } from '../types/abuse-response-target.types';

export const ABUSE_REPORT_DECISIONS = [
	AbuseReportStatus.ACTIONED,
	AbuseReportStatus.NO_ACTION,
	AbuseReportStatus.REFERRED,
] as const;
export type AbuseReportDecision = (typeof ABUSE_REPORT_DECISIONS)[number];

export const APPEALABLE_REPORT_STATUSES = [
	AbuseReportStatus.MATCHED,
	AbuseReportStatus.IN_REVIEW,
	AbuseReportStatus.ACTIONED,
] as const;

export const UPHELD_REPORT_STATUSES = [
	AbuseReportStatus.ACTIONED,
	AbuseReportStatus.APPEALED,
] as const;

export const SETTLED_REPORT_STATUSES = [
	AbuseReportStatus.NO_ACTION,
	AbuseReportStatus.CLOSED,
] as const;

export const RESTRICTED_REPORT_CATEGORIES: ReadonlySet<AbuseReportCategory> =
	new Set([AbuseReportCategory.CSAM]);

export const ISP_COMPLAINT_TARGET = 'isp_complaint';

export const DECIDED_REPORT_STATUSES: ReadonlySet<AbuseReportStatus> = new Set([
	...ABUSE_REPORT_DECISIONS,
	AbuseReportStatus.CLOSED,
]);

export const ABUSE_REPORT_DUE_SOON_SECONDS = 8 * SECONDS_PER_HOUR;

const SAME_BUSINESS_DAY = { businessDays: 0 } as const;
const STANDARD_TARGET = { businessDays: 3 } as const;

export const ABUSE_RESPONSE_TARGETS: Readonly<
	Record<AbuseReportCategory | typeof ISP_COMPLAINT_TARGET, AbuseResponseTarget>
> = {
	[AbuseReportCategory.CSAM]: { hours: 1 },
	[AbuseReportCategory.THREAT_TO_LIFE]: { hours: 1 },
	[AbuseReportCategory.PHISHING]: SAME_BUSINESS_DAY,
	[AbuseReportCategory.MALWARE]: SAME_BUSINESS_DAY,
	[ISP_COMPLAINT_TARGET]: { businessDays: 1 },
	[AbuseReportCategory.COPYRIGHT]: { businessDays: 2 },
	[AbuseReportCategory.TRADEMARK]: STANDARD_TARGET,
	[AbuseReportCategory.NON_CONSENSUAL_IMAGERY]: STANDARD_TARGET,
	[AbuseReportCategory.NETWORK_ABUSE]: STANDARD_TARGET,
	[AbuseReportCategory.OTHER]: STANDARD_TARGET,
};

export const AbuseHostnameKind = {
	PREVIEW: 'preview',
	PORT: 'port',
} as const;
export type AbuseHostnameKind =
	(typeof AbuseHostnameKind)[keyof typeof AbuseHostnameKind];

export const ABUSE_REPORT_MATCH_LOOKBACK_SECONDS = 30 * SECONDS_PER_DAY;

export const IMMEDIATE_TAKEDOWN_CATEGORIES: ReadonlySet<AbuseReportCategory> =
	new Set([AbuseReportCategory.CSAM, AbuseReportCategory.THREAT_TO_LIFE]);

export const AUTOMATIC_TAKEDOWN_NOTE =
	'Disabled automatically on report; a person reviews it within the response target.';

export const ABUSE_EVIDENCE_RETENTION = {
	standardSeconds: 180 * SECONDS_PER_DAY,
	restrictedSeconds: 365 * SECONDS_PER_DAY,
} as const;

export const PREVIEW_CAPTURE = {
	timeoutMilliseconds: 15_000,
	maximumBodyBytes: 256 * 1_024,
	userAgent: 'Snapflow-Abuse-Evidence/1.0',
} as const;

export const ABUSE_HOSTNAME_RELEASE_JOB = {
	expression: CronExpression.EVERY_MINUTE,
	name: 'release-abuse-hostnames',
	lockTtlSeconds: SECONDS_PER_MINUTE,
} as const;

export const ABUSE_EVIDENCE_CLEANUP_JOB = {
	expression: CronExpression.EVERY_HOUR,
	name: 'delete-expired-abuse-evidence',
	lockTtlSeconds: 10 * SECONDS_PER_MINUTE,
	batchSize: 500,
	maximumBatches: 100,
} as const;

export const DMCA_RESTORATION = {
	minimumBusinessDays: 10,
	maximumBusinessDays: 14,
	forwardWithinBusinessDays: 1,
	restoreAfterHourUtc: 12,
} as const;

export const DMCA_RESTORATION_JOB = {
	expression: CronExpression.EVERY_HOUR,
	name: 'restore-counter-noticed-material',
	lockTtlSeconds: 10 * SECONDS_PER_MINUTE,
	batchSize: 100,
} as const;

export const AbuseReportErrorCode = {
	REPORT_NOT_FOUND: 'abuse_report_not_found',
	ALREADY_DECIDED: 'abuse_report_already_decided',
	CONTACT_REQUIRED: 'abuse_report_contact_required',
	DMCA_INCOMPLETE: 'abuse_report_dmca_incomplete',
	HUMAN_VERIFICATION_FAILED: 'human_verification_failed',
	ACTION_INVALID: 'abuse_case_action_invalid',
	APPEAL_NOT_ALLOWED: 'abuse_report_appeal_not_allowed',
	COUNTER_NOTICE_REQUIRED: 'abuse_report_counter_notice_required',
	WINDOW_INVALID: 'isp_complaint_window_invalid',
	CONNECTION_WINDOW_INVALID: 'connection_report_window_invalid',
	COURT_ACTION_INVALID: 'abuse_report_court_action_invalid',
	COUNTER_NOTICE_FORWARD_INVALID: 'abuse_report_counter_notice_forward_invalid',
} as const;
export type AbuseReportErrorCode =
	(typeof AbuseReportErrorCode)[keyof typeof AbuseReportErrorCode];

export const OPEN_REPORT_STATUSES = [
	AbuseReportStatus.RECEIVED,
	AbuseReportStatus.ACKNOWLEDGED,
	AbuseReportStatus.MATCHED,
	AbuseReportStatus.UNMATCHED,
	AbuseReportStatus.IN_REVIEW,
	AbuseReportStatus.APPEALED,
] as const;
