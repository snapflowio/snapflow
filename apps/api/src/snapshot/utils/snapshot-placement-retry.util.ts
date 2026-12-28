/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { millisecondsBetween } from '../../common/utils/time.util';
import { PLACEMENT_RETRY_ERROR_CODES } from '../../machine-job/constants/placement-retry.constants';
import type { Job } from '../../machine-job/entities/job.entity';
import { PLACEMENT_TIMEOUT_MS } from '../constants/snapshot.constants';
import type { Snapshot } from '../entities/snapshot.entity';

export function withinPlacementWindow(
	snapshot: Pick<Snapshot, 'placementRequestedAt'>
): boolean {
	return (
		millisecondsBetween(snapshot.placementRequestedAt, new Date()) <=
		PLACEMENT_TIMEOUT_MS
	);
}

export function failedOnHost(job: Pick<Job, 'executionResult'>): boolean {
	const result = job.executionResult;
	return (
		!result ||
		(result.retryable && PLACEMENT_RETRY_ERROR_CODES.has(result.errorCode))
	);
}
