/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const POSTGRES_SQLSTATE = {
	SERIALIZATION_FAILURE: '40001',
	DEADLOCK_DETECTED: '40P01',
	LOCK_NOT_AVAILABLE: '55P03',
} as const;

export const RETRYABLE_TRANSACTION_SQLSTATES: ReadonlySet<unknown> = new Set([
	POSTGRES_SQLSTATE.SERIALIZATION_FAILURE,
	POSTGRES_SQLSTATE.DEADLOCK_DETECTED,
]);

export const TRANSIENT_DATABASE_SQLSTATES: ReadonlySet<unknown> = new Set([
	...RETRYABLE_TRANSACTION_SQLSTATES,
	POSTGRES_SQLSTATE.LOCK_NOT_AVAILABLE,
]);

export const TRANSACTION_RETRY_POLICY = {
	maximumAttempts: 5,
	baseDelayMilliseconds: 10,
} as const;

export const TRANSIENT_DATABASE_RETRY_AFTER_SECONDS = 1;
