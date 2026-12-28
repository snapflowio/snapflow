/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { BYTES_PER_GIB } from '@snapflow/schemas/common/constants/byte.constants';
import {
	MILLISECONDS_PER_DAY,
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';

export const LOG_OBJECT_KEY_PREFIX = 'logs';
export const LOG_CHUNK_OBJECT_SUFFIX = '.ndjson.gz';

export const MACHINE_LOG_LIMITS = {
	MAXIMUM_CHUNKS_PER_REQUEST: 64,
	MAXIMUM_CHUNK_BYTES: 8 << 20,
	UPLOAD_PERIOD_HOURS: 24,
} as const;

export const LOG_READ_LIMITS = {
	CHUNKS_PER_PAGE: 32,
	CONCURRENT_SOURCES: 4,
	CONCURRENT_CHUNKS: 4,
	MAXIMUM_SERVICE_SOURCES: 100,
	MAXIMUM_SCANNED_CHUNKS: 512,
	MAXIMUM_SCANNED_BYTES: 64 << 20,
} as const;

export const LOG_BUDGET = {
	DAILY_BYTES: {
		[LogSourceKind.WORKLOAD]: 2 * BYTES_PER_GIB,
		[LogSourceKind.DEPLOYMENT]: BYTES_PER_GIB,
	},
	NOTICE_KEY_PREFIX: 'log.budget-exceeded',
} as const;

export const API_LOG_CONTAINER = 'snapflow';

export const LOG_APPEND_LOCK = {
	KEY_PREFIX: 'log-append-',
	TTL_SECONDS: 30,
	WAIT_MILLISECONDS: MILLISECONDS_PER_MINUTE,
} as const;

export const LOG_RETENTION = {
	JOB: 'prune-expired-log-chunks',
	BATCH_SIZE: 500,
	DELETED_WORKLOADS_BATCH_SIZE: 50,
	LOCK_KEY: 'prune-expired-log-chunks-lock',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;
export const LOG_ORPHAN_SWEEP = {
	JOB: 'delete-unindexed-log-objects',
	EXPRESSION: CronExpression.EVERY_DAY_AT_4AM,
	LOCK_KEY: 'delete-unindexed-log-objects-lock',
	LOCK_TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
	GRACE_MILLISECONDS: MILLISECONDS_PER_DAY,
} as const;

export const LOG_RESERVATION = {
	TTL_SECONDS: LOG_ORPHAN_SWEEP.GRACE_MILLISECONDS / MILLISECONDS_PER_SECOND,
} as const;

export const MAXIMUM_DECODED_LOG_CHUNK_BYTES = 32 << 20;
