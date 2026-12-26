/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';

export const EGRESS_TIER_ROUTE = 'egress-tier';

export const EGRESS_TIER_SWEEP = {
	expression: CronExpression.EVERY_10_MINUTES,
	jobName: 'evaluate-organization-egress-tiers',
	batchSize: 500,
} as const;

export const EGRESS_QUOTA_NOTICE_KEY = 'egress-quota';
