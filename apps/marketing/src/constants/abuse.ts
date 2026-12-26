/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { AbuseReportCategory } from '@snapflow/api-client';

export const ABUSE_CATEGORY_LABEL = {
	[AbuseReportCategory.Phishing]: 'Phishing',
	[AbuseReportCategory.Malware]: 'Malware',
	[AbuseReportCategory.Csam]: 'Child sexual abuse material (CSAM)',
	[AbuseReportCategory.NonConsensualImagery]: 'Non-consensual intimate imagery',
	[AbuseReportCategory.Copyright]: 'Copyright infringement (DMCA)',
	[AbuseReportCategory.Trademark]: 'Trademark infringement',
	[AbuseReportCategory.NetworkAbuse]: 'Network abuse (scanning, spam, attacks)',
	[AbuseReportCategory.ThreatToLife]: 'Threat to life or safety',
	[AbuseReportCategory.Other]: 'Something else',
} as const satisfies Record<AbuseReportCategory, string>;

export const API_BASE_PATH = '/api';

export const ABUSE_URL_QUERY_PARAMETER = 'url';

export const ABUSE_FORM_MESSAGE = {
	VERIFICATION_PENDING:
		'Finish the human check above the submit button, then send the report again.',
	VERIFICATION_UNAVAILABLE:
		'The human check could not load. Allow challenges.cloudflare.com, then press the button again.',
	VERIFICATION_FAILED:
		"We couldn't confirm you're human. Press the button again to retry the check.",
	CONFIG_UNAVAILABLE:
		'The report form could not reach Snapflow. Try again shortly or email the abuse address above.',
	SUBMIT_FAILED:
		'The report could not be sent. Check the fields and try again, or email the abuse address above.',
} as const;
