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
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { AbuseReportStatus } from '../enums/abuse-report-status.enum';

const LOOKUP_TIMEOUT_SECONDS = 5;

export const WEB_RISK_LOOKUP = {
	url: 'https://webrisk.googleapis.com/v1/uris:search',
	keyHeader: 'x-goog-api-key',
	threatTypes: ['SOCIAL_ENGINEERING', 'MALWARE', 'UNWANTED_SOFTWARE'],
	timeoutMilliseconds: LOOKUP_TIMEOUT_SECONDS * MILLISECONDS_PER_SECOND,
} as const;

export const THREAT_LISTED_CATEGORIES: ReadonlySet<AbuseReportCategory> =
	new Set([AbuseReportCategory.PHISHING, AbuseReportCategory.MALWARE]);

export const UNDECIDED_REPORT_STATUSES: ReadonlySet<AbuseReportStatus> =
	new Set([AbuseReportStatus.MATCHED, AbuseReportStatus.IN_REVIEW]);

export const THREAT_LISTED_TAKEDOWN_NOTE =
	'Disabled automatically: the reported URL is on the Google Web Risk list of unsafe sites.';

export const ABUSE_THREAT_LIST_JOB = {
	expression: CronExpression.EVERY_10_MINUTES,
	name: 'confirm-listed-abuse-reports',
	lockTtlSeconds: 10 * SECONDS_PER_MINUTE,
	batchSize: 50,
} as const;
