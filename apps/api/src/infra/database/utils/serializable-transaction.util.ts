/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { IsolationLevel } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import {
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

export async function runRetriedTransaction<Result>(
	entityManager: EntityManager,
	isolationLevel: RetriedIsolationLevel,
	operation: (manager: EntityManager) => Promise<Result>
): Promise<Result> {
	for (
		let attempt = 1;
		attempt <= TRANSACTION_RETRY_POLICY.maximumAttempts;
		attempt += 1
	) {
		try {
			return await entityManager.transactional(operation, { isolationLevel });
		} catch (error) {
			if (
				!hasSqlState(error, RETRYABLE_TRANSACTION_SQLSTATES) ||
				attempt === TRANSACTION_RETRY_POLICY.maximumAttempts
			) {
				throw error;
			}
			const exponentialDelay =
				TRANSACTION_RETRY_POLICY.baseDelayMilliseconds * 2 ** (attempt - 1);
			const jitter = Math.floor(
				Math.random() * TRANSACTION_RETRY_POLICY.baseDelayMilliseconds
			);
			await sleep(exponentialDelay + jitter);
		}
	}
	throw new Error('Transaction retry loop was exhausted');
}

export function isTransientDatabaseError(error: unknown): boolean {
	return hasSqlState(error, TRANSIENT_DATABASE_SQLSTATES);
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
