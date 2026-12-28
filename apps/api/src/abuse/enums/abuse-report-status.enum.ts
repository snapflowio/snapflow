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

export const AbuseReportStatus = {
	RECEIVED: 'received',
	ACKNOWLEDGED: 'acknowledged',
	MATCHED: 'matched',
	UNMATCHED: 'unmatched',
	IN_REVIEW: 'in_review',
	ACTIONED: 'actioned',
	NO_ACTION: 'no_action',
	REFERRED: 'referred',
	APPEALED: 'appealed',
	CLOSED: 'closed',
} as const;

export type AbuseReportStatus =
	(typeof AbuseReportStatus)[keyof typeof AbuseReportStatus];

export const abuseReportStatusSchema = contract(
	'AbuseReportStatus',
	z.enum(AbuseReportStatus)
);
