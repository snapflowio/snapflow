/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { ConnectionException, IsolationLevel } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { fullJitterBackoffMilliseconds } from '../../../common/utils/concurrency/full-jitter-backoff.util';
import {
	DATABASE_CONNECTION_LOST_MESSAGES,
	DATABASE_SOCKET_ERROR_CODES,
	POSTGRES_DATA_EXCEPTION_CLASS,
	RETRYABLE_TRANSACTION_SQLSTATES,
	TRANSACTION_RETRY_POLICY,
	TRANSIENT_DATABASE_SQLSTATES,
} from '../constants/transaction-retry.constants';

type RetriedIsolationLevel =
	| IsolationLevel.REPEATABLE_READ
	| IsolationLevel.SERIALIZABLE;

export function runSerializableTransaction<Result>(
	entityManager: EntityManager,
	operation: (manager: EntityManager) => Promise<Result>
): Promise<Result> {
	return runRetriedTransaction(
		entityManager,
		IsolationLevel.SERIALIZABLE,
		operation
	);
}

export function runRetriedTransaction<Result>(
	entityManager: EntityManager,
	isolationLevel: RetriedIsolationLevel,
	operation: (manager: EntityManager) => Promise<Result>
): Promise<Result> {
	return retryTransactionConflicts(() =>
		entityManager.transactional(operation, { isolationLevel })
	);
}

export async function retryTransactionConflicts<Result>(
	transaction: () => Promise<Result>
): Promise<Result> {
	for (
		let attempt = 1;
		attempt <= TRANSACTION_RETRY_POLICY.maximumAttempts;
		attempt += 1
	) {
		try {
			return await transaction();
		} catch (error) {
			if (
				!hasSqlState(error, RETRYABLE_TRANSACTION_SQLSTATES) ||
				attempt === TRANSACTION_RETRY_POLICY.maximumAttempts
			) {
				throw error;
			}
			await sleep(
				fullJitterBackoffMilliseconds(
					attempt - 1,
					TRANSACTION_RETRY_POLICY.backoff
				),
				undefined,
				{ signal: scopedAbortSignal() }
			);
		}
	}
	throw new Error('Transaction retry loop was exhausted');
}

export function isTransientDatabaseError(error: unknown): boolean {
	if (
		error instanceof ConnectionException ||
		(error instanceof Error &&
			DATABASE_CONNECTION_LOST_MESSAGES.has(error.message))
	) {
		return true;
	}
	return (
		hasStringCode(error) &&
		(TRANSIENT_DATABASE_SQLSTATES.has(error.code) ||
			DATABASE_SOCKET_ERROR_CODES.has(error.code))
	);
}

export function isDatabaseDataException(error: unknown): boolean {
	return (
		hasStringCode(error) && error.code.startsWith(POSTGRES_DATA_EXCEPTION_CLASS)
	);
}

function hasStringCode(error: unknown): error is { code: string } {
	return (
		typeof error === 'object' &&
		error !== null &&
		'code' in error &&
		typeof error.code === 'string'
	);
}

function hasSqlState(
	error: unknown,
	sqlStates: ReadonlySet<unknown>
): error is { code: string } {
	return (
		typeof error === 'object' &&
		error !== null &&
		'code' in error &&
		sqlStates.has(error.code)
	);
}
