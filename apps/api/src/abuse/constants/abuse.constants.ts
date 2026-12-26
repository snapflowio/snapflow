/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { AbuseCaseAction } from '../enums/abuse-case-action.enum';

export const ABUSE_THROTTLE = {
	bandwidthBps: 1_000_000,
	connectionsPerSecond: 5,
} as const;

export const ABUSE_TIGHT_CAPS = {
	bandwidthBps: 256_000,
	connectionsPerSecond: 1,
} as const;

const RELEASE_AFTER_QUIET_MINUTES = 30;

export const ABUSE_LADDER = {
	releaseAfterQuietMilliseconds:
		RELEASE_AFTER_QUIET_MINUTES * MILLISECONDS_PER_MINUTE,
	suspensionCleanupGracePeriodHours: 24,
} as const;

export const ABUSE_REPORT_LIMITS = {
	maximumWorkloads: 1_024,
	minimumFindings: 1,
	maximumFindings: 32,
	minimumCount: 1,
	maximumDetailLength: 2_048,
} as const;

export const ABUSE_THROTTLE_RELEASE_JOB = {
	expression: CronExpression.EVERY_MINUTE,
	name: 'release-abuse-throttles',
	lockTtlSeconds: 60,
	batchSize: 100,
} as const;

export const ABUSE_SUSPENSION_PROPOSAL = {
	action: AbuseCaseAction.SUSPEND_ORGANIZATION,
} as const;

export const REPEAT_INFRINGER_POLICY = {
	upheldNoticeThreshold: 3,
	windowMonths: 12,
	terminationReason:
		'The account was terminated under the repeat infringer policy',
} as const;

export const AbuseErrorCode = {
	CASE_NOT_FOUND: 'abuse_case_not_found',
	CASE_RESOLVED: 'abuse_case_resolved',
	RESUME_NOT_ALLOWED: 'abuse_case_resume_not_allowed',
	PROPOSAL_NOT_PENDING: 'abuse_case_proposal_not_pending',
	NCMEC_REPORT_INVALID: 'abuse_case_ncmec_report_invalid',
	REPEAT_INFRINGER_NOT_FLAGGED: 'abuse_case_repeat_infringer_not_flagged',
	APPEAL_NOT_FOUND: 'abuse_appeal_not_found',
	APPEAL_DECIDED: 'abuse_appeal_decided',
	APPEAL_REVIEWER_INVOLVED: 'abuse_appeal_reviewer_involved',
} as const;

export const ABUSE_NOTICE_KEY_PREFIX = 'abuse';
