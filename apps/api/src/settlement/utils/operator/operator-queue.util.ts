/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Logger } from '@nestjs/common';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { RelayRefusedException } from '../../exceptions/relay-refused.exception';
import { isDefinitiveRevert } from '../chain-error.util';

export interface QueuedRelay<T> {
	relay(item: T): Promise<void>;
	fail(item: T, reason: string): Promise<void>;
	retried?(item: T): Promise<void>;
}

function relayFailureReason(error: unknown): string | null {
	if (isDefinitiveRevert(error)) return error.shortMessage;
	if (error instanceof RelayRefusedException) return error.message;
	return null;
}

async function settleFailure(
	logger: Logger,
	outcome: () => Promise<void> | undefined
): Promise<void> {
	try {
		await outcome();
	} catch (error) {
		if (isChainUnreachable(error)) throw error;
		logger.error(
			'Recording the outcome of a queued item failed; it stays queued for the next run',
			error
		);
	}
}

export async function relayEach<T>(
	queued: readonly T[],
	logger: Logger,
	{ relay, fail, retried }: QueuedRelay<T>
): Promise<void> {
	for (const item of queued) {
		scopedAbortSignal()?.throwIfAborted();
		try {
			await relay(item);
		} catch (error) {
			if (isChainUnreachable(error)) throw error;
			const reason = relayFailureReason(error);
			if (reason === null) {
				logger.error(
					'Relaying a queued item failed; it stays queued for the next run',
					error
				);
				await settleFailure(logger, () => retried?.(item));
				continue;
			}
			logger.error('Relaying a queued item failed', error);
			await settleFailure(logger, () => fail(item, reason));
		}
	}
}

interface QueuedOutcomes {
	fail(manager: EntityManager, id: string, reason: string): Promise<unknown>;
}

export async function failQueued(
	entityManager: EntityManager,
	logger: Logger,
	outcomes: QueuedOutcomes,
	failure: { id: string; description: string; reason: string }
): Promise<void> {
	logger.warn(`${failure.description} was not relayed: ${failure.reason}`);
	scopedAbortSignal()?.throwIfAborted();
	await entityManager
		.fork()
		.transactional((manager) =>
			outcomes.fail(manager, failure.id, failure.reason)
		);
}
