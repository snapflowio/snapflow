/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const AbuseReportCategory = {
	PHISHING: 'phishing',
	MALWARE: 'malware',
	CSAM: 'csam',
	NON_CONSENSUAL_IMAGERY: 'non_consensual_imagery',
	COPYRIGHT: 'copyright',
	TRADEMARK: 'trademark',
	NETWORK_ABUSE: 'network_abuse',
	THREAT_TO_LIFE: 'threat_to_life',
	OTHER: 'other',
} as const;

export type AbuseReportCategory =
	(typeof AbuseReportCategory)[keyof typeof AbuseReportCategory];

export const abuseReportCategorySchema = contract(
	'AbuseReportCategory',
	z.enum(AbuseReportCategory)
);
