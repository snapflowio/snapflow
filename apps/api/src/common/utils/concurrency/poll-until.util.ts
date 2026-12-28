/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { setTimeout as sleep } from 'node:timers/promises';
import { isTransientInfrastructureError } from '../error/classify-exception.util';

export interface PollOptions {
	timeoutMilliseconds?: number;
	intervalMilliseconds: number;
	signal?: AbortSignal;
}

export async function pollUntil<Result>(
	check: (restartTimeout: () => void) => Promise<Result | null>,
	{
		timeoutMilliseconds = Number.POSITIVE_INFINITY,
		intervalMilliseconds,
		signal,
	}: PollOptions
): Promise<Result | null> {
	let startedAt = Date.now();
	const restartTimeout = () => {
		startedAt = Date.now();
	};
	const timedOut = () => Date.now() - startedAt >= timeoutMilliseconds;
	for (;;) {
		signal?.throwIfAborted();
		try {
			const result = await check(restartTimeout);
			if (result !== null) return result;
			if (timedOut()) return null;
		} catch (error) {
			if (!isTransientInfrastructureError(error) || timedOut()) throw error;
		}
		await sleep(intervalMilliseconds, undefined, { signal });
	}
}
