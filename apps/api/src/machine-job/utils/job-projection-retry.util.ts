/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { fullJitterBackoffMilliseconds } from '../../common/utils/concurrency/full-jitter-backoff.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { JOB_PROJECTION_RETRY } from '../constants/job-execution.constants';
import { JobProjectionStatus } from '../enums/job-projection-status.enum';

type ProjectionFailureOutcome =
	| { status: JobProjectionStatus.PENDING; retryAt: Date }
	| { status: JobProjectionStatus.FAILED; retryAt: null };

export function projectionRetryExhausted(
	completedAt: Date | null,
	at: Date
): boolean {
	return (
		completedAt !== null &&
		addMilliseconds(completedAt, JOB_PROJECTION_RETRY.windowMilliseconds) <= at
	);
}

export function projectionFailureOutcome(
	attempts: number,
	completedAt: Date | null,
	failedAt: Date
): ProjectionFailureOutcome {
	if (projectionRetryExhausted(completedAt, failedAt)) {
		return { status: JobProjectionStatus.FAILED, retryAt: null };
	}
	const delay = fullJitterBackoffMilliseconds(attempts - 1, {
		baseMilliseconds: JOB_PROJECTION_RETRY.baseDelayMilliseconds,
		capMilliseconds: JOB_PROJECTION_RETRY.maxDelayMilliseconds,
	});
	return {
		status: JobProjectionStatus.PENDING,
		retryAt: addMilliseconds(failedAt, delay),
	};
}
