/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { fullJitterBackoffMilliseconds } from '../../common/utils/concurrency/full-jitter-backoff.util';
import {
	addMilliseconds,
	millisecondsBetween,
} from '../../common/utils/time.util';
import {
	JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS,
	JOB_CREDENTIAL_RETRY_MAX_DELAY_MILLISECONDS,
} from '../constants/job-execution.constants';
import type { Job } from '../entities/job.entity';

export function transientCredentialRetryAt(
	job: Pick<Job, 'createdAt'>,
	now: Date
): Date {
	const waited = Math.max(0, millisecondsBetween(job.createdAt, now));
	const doublings = Math.floor(
		Math.log2(Math.max(1, waited / JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS))
	);
	return addMilliseconds(
		now,
		fullJitterBackoffMilliseconds(doublings, {
			baseMilliseconds: JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS,
			capMilliseconds: JOB_CREDENTIAL_RETRY_MAX_DELAY_MILLISECONDS,
		})
	);
}
