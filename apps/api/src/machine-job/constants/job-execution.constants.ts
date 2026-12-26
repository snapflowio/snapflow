/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { JobStatus } from '../enums/job-status.enum';
import { JobType } from '../enums/job-type.enum';

export const JOB_POLL_DEFAULT_LIMIT = 10;
export const JOB_POLL_MAX_LIMIT = 100;
export const JOB_POLL_MAX_HELD_JOBS = 1_000;

export const JOB_DEFAULT_MAX_ATTEMPTS = 3;
export const JOB_LEASE_EXPIRY_BATCH_SIZE = 500;
export const JOB_LEASE_EXPIRY_MACHINE_BATCH_SIZE = 100;
export const JOB_PROJECTION_BATCH_SIZE = 100;
export const JOB_PROJECTION_CONCURRENCY = 10;
export const JOB_PROJECTION_STALE_AFTER_MINUTES = 5;
export const JOB_PROJECTION_RETRY = {
	windowMilliseconds: 23 * MILLISECONDS_PER_HOUR,
	baseDelayMilliseconds: 30 * MILLISECONDS_PER_SECOND,
	maxDelayMilliseconds: MILLISECONDS_PER_HOUR,
} as const;
export const JOB_SUPERSEDED_MESSAGE = 'Superseded by job';

export const JOB_LEASE_DURATION_MILLISECONDS = 10 * MILLISECONDS_PER_MINUTE;
export const JOB_CREDENTIAL_RETRY_DELAY_MILLISECONDS = MILLISECONDS_PER_MINUTE;
export const JOB_CREDENTIAL_RETRY_MAX_DELAY_MILLISECONDS =
	15 * MILLISECONDS_PER_MINUTE;
export const JOB_CREDENTIALS_UNAVAILABLE_MESSAGE =
	'Snapflow could not issue the credentials this job needs';

export const JOB_CONTROLLER_PATH = 'jobs';
export const JOB_STATUS_ROUTE = ':jobId/status';
export const JOB_STATUS_REQUEST_BODY_LIMIT = '4mb';
export const JOB_ERROR_MESSAGE_MAX_LENGTH = 2_048;
export const JOB_ERROR_MESSAGE_EXAMPLE = 'Failed to create sandbox';

export const UNFINISHED_JOB_STATUSES: readonly JobStatus[] = [
	JobStatus.PENDING,
	JobStatus.IN_PROGRESS,
];

export const SNAPSHOT_BUILD_TIMEOUT_SECONDS = 15 * SECONDS_PER_MINUTE;

export const JOB_SETTLEMENT_POLL_MILLISECONDS = MILLISECONDS_PER_SECOND;

export const TERMINAL_JOB_STATUSES: ReadonlySet<JobStatus> = new Set([
	JobStatus.COMPLETED,
	JobStatus.FAILED,
]);

export const RELIABILITY_EXEMPT_JOB_TYPES: ReadonlySet<JobType> = new Set([
	JobType.QUALIFY_MACHINE,
	JobType.BENCHMARK_MACHINE,
	JobType.FREE_DISK_SPACE,
]);

export const TRANSIENT_NETWORK_ERROR_CODES: ReadonlySet<string> = new Set([
	'ECONNREFUSED',
	'ECONNRESET',
	'ETIMEDOUT',
	'EAI_AGAIN',
]);

export const AWS_SERVER_FAULT = 'server';
