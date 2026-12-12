/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import type { MikroORM } from '@mikro-orm/postgresql';
import type { Logger } from '@nestjs/common';
import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

const RECHECK_MAXIMUM_DELAY_MINUTES = 30;
const RECHECK_INITIAL_DELAY_MILLISECONDS = MILLISECONDS_PER_MINUTE;
const RECHECK_MAXIMUM_DELAY_MILLISECONDS =
	RECHECK_MAXIMUM_DELAY_MINUTES * MILLISECONDS_PER_MINUTE;
const RETRY_BACKOFF_FACTOR = 2;

export const RECHECK_OUTCOME = {
	SETTLED: 'settled',
	WAITING: 'waiting',
	BACKING_OFF: 'backing-off',
	IDLE: 'idle',
} as const;

export type RecheckOutcome =
	(typeof RECHECK_OUTCOME)[keyof typeof RECHECK_OUTCOME];

export function combineRecheckOutcomes(
	outcomes: readonly RecheckOutcome[]
): RecheckOutcome {
	if (outcomes.includes(RECHECK_OUTCOME.BACKING_OFF)) {
		return RECHECK_OUTCOME.BACKING_OFF;
	}
	if (outcomes.includes(RECHECK_OUTCOME.WAITING)) {
		return RECHECK_OUTCOME.WAITING;
	}
	return RECHECK_OUTCOME.SETTLED;
}

export interface BackoffRecheckLoopOptions {
	readonly orm: MikroORM;
	readonly logger: Logger;
	readonly failureMessage: string;
	readonly run: (signal: AbortSignal) => Promise<RecheckOutcome>;
}

export class BackoffRecheckLoop {
	readonly #abort = new AbortController();
	#running: Promise<void> | null = null;
	#recheck: NodeJS.Timeout | null = null;
	#delayMilliseconds = RECHECK_INITIAL_DELAY_MILLISECONDS;

	constructor(private readonly options: BackoffRecheckLoopOptions) {}

	trigger(): void {
		const { orm, logger, failureMessage, run } = this.options;
		const signal = this.#abort.signal;
		this.#running ??= RequestContext.create(orm.em, () => run(signal))
			.then((outcome) => this.settle(outcome))
			.catch((error: unknown) => {
				if (!signal.aborted) {
					logger.error(failureMessage, error);
					this.schedule(true);
				}
			})
			.finally(() => {
				this.#running = null;
			});
	}

	resetBackoff(): void {
		this.#delayMilliseconds = RECHECK_INITIAL_DELAY_MILLISECONDS;
	}

	stop(): void {
		this.#abort.abort();
		if (this.#recheck) clearTimeout(this.#recheck);
	}

	private settle(outcome: RecheckOutcome): void {
		switch (outcome) {
			case RECHECK_OUTCOME.SETTLED:
				this.resetBackoff();
				return;
			case RECHECK_OUTCOME.WAITING:
				this.schedule(false);
				return;
			case RECHECK_OUTCOME.BACKING_OFF:
				this.schedule(true);
				return;
			case RECHECK_OUTCOME.IDLE:
				return;
		}
	}

	private schedule(afterFailure: boolean): void {
		if (this.#abort.signal.aborted) return;
		if (this.#recheck) clearTimeout(this.#recheck);
		const delay = this.#delayMilliseconds;
		if (afterFailure) {
			this.#delayMilliseconds = Math.min(
				delay * RETRY_BACKOFF_FACTOR,
				RECHECK_MAXIMUM_DELAY_MILLISECONDS
			);
		}
		this.#recheck = setTimeout(() => this.trigger(), delay);
		this.#recheck.unref();
	}
}
