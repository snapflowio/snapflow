/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import { useInterval } from 'runed';
import { createSubscriber } from 'svelte/reactivity';

export class Clock {
	#now = $state(Date.now());

	constructor(tickMilliseconds: number) {
		useInterval(tickMilliseconds, {
			callback: () => {
				this.#now = Date.now();
			},
		});
	}

	get now(): number {
		return this.#now;
	}
}

class SharedClock {
	#now = Date.now();
	readonly #subscribe: () => void;

	constructor(tickMilliseconds: number) {
		this.#subscribe = createSubscriber((update) => {
			this.#now = Date.now();
			const interval = setInterval(() => {
				this.#now = Date.now();
				update();
			}, tickMilliseconds);
			return () => clearInterval(interval);
		});
	}

	get now(): number {
		this.#subscribe();
		return this.#now;
	}
}

export const minuteClock = new SharedClock(MILLISECONDS_PER_MINUTE);

export const secondClock = new SharedClock(MILLISECONDS_PER_SECOND);
