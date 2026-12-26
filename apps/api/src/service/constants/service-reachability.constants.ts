/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { EdgeErrorCode } from '@snapflow/schemas/networking/constants/edge-error.constants';

export const SERVICE_REACHABILITY = {
	JOB: 'check-service-reachability',
	EXPRESSION: CronExpression.EVERY_10_SECONDS,
	LOCK_TTL_SECONDS: 2 * SECONDS_PER_MINUTE,
	BATCH_SIZE: 40,
	CONCURRENCY: 8,
	RECHECK_SECONDS: 30,
	TIMEOUT_MILLISECONDS: 10 * MILLISECONDS_PER_SECOND,
	MAXIMUM_BODY_BYTES: 0,
	UNREACHABLE_AFTER_FAILURES: 3,
	REACHABLE_AFTER_SUCCESSES: 2,
	USER_AGENT: 'Snapflow-Reachability-Check',
} as const;

export const UNREACHABLE_EDGE_ERRORS: ReadonlySet<string> = new Set([
	EdgeErrorCode.ROUTE_NOT_FOUND,
	EdgeErrorCode.HOST_NOT_RUNNING,
	EdgeErrorCode.SERVICE_STOPPED,
	EdgeErrorCode.NO_READY_BACKEND,
	EdgeErrorCode.UPSTREAM_UNAVAILABLE,
	EdgeErrorCode.TARGET_UNAVAILABLE,
]);

export const UNREACHABLE_STATUSES: ReadonlySet<number> = new Set([
	502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 530,
]);

export const PublicUrlFailureKind = {
	NO_ANSWER: 'no_answer',
	DESTINATION: 'destination',
	EDGE: 'edge',
	STATUS: 'status',
} as const;
export type PublicUrlFailureKind =
	(typeof PublicUrlFailureKind)[keyof typeof PublicUrlFailureKind];

export const SERVICE_REACHABILITY_FAILURE = {
	noAnswer: (url: string, reason: string) =>
		`The public link ${url} does not answer: ${reason}`,
	destination: (url: string) =>
		`The public link ${url} does not answer: its name does not point to a public address`,
	edge: (url: string, code: string) =>
		`The public link ${url} does not reach the service: ${code.replaceAll('_', ' ')}`,
	status: (url: string, status: number) =>
		`The public link ${url} answered ${status}`,
} as const;
