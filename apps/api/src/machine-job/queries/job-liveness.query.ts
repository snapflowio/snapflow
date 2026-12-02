/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { Job } from '../entities/job.entity';
import { JobProjectionStatus } from '../enums/job-projection-status.enum';

export const UNSETTLED_JOB_PROJECTIONS: readonly JobProjectionStatus[] = [
	JobProjectionStatus.PENDING,
	JobProjectionStatus.PROCESSING,
];

export const LIVE_JOB_SQL = `(job."completedAt" IS NULL OR job."projectionStatus" = ANY(ARRAY[?]::job_projection_status_enum[]))`;

export const LIVE_JOB_FILTER = {
	$or: [
		{ completedAt: null },
		{ projectionStatus: { $in: [...UNSETTLED_JOB_PROJECTIONS] } },
	],
} satisfies FilterQuery<Job>;
