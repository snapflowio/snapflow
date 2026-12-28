/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { once } from 'node:events';

interface Waiting {
	owner: string;
	granted: AbortController;
}

export class FairSlots {
	private readonly active: string[] = [];
	private waiting: Waiting[] = [];

	constructor(
		private readonly total: number,
		private readonly perOwner: number
	) {}

	hasRoom(owner: string): boolean {
		return (
			this.active.length < this.total &&
			this.active.filter((active) => active === owner).length < this.perOwner
		);
	}

	async holding<Result>(
		owner: string,
		signal: AbortSignal,
		work: () => Promise<Result>
	): Promise<Result> {
		await this.acquire(owner, signal);
		try {
			return await work();
		} finally {
			this.release(owner);
		}
	}

	private async acquire(owner: string, signal: AbortSignal): Promise<void> {
		signal.throwIfAborted();
		const turn: Waiting = { owner, granted: new AbortController() };
		this.waiting.push(turn);
		this.grant();
		if (turn.granted.signal.aborted) return;
		try {
			await once(turn.granted.signal, 'abort', { signal });
		} catch (error) {
			if (turn.granted.signal.aborted) this.release(owner);
			this.waiting = this.waiting.filter((waiting) => waiting !== turn);
			throw error;
		}
	}

	private release(owner: string): void {
		this.active.splice(this.active.indexOf(owner), 1);
		this.grant();
	}

	private grant(): void {
		this.waiting = this.waiting.filter(({ owner, granted }) => {
			if (!this.hasRoom(owner)) return true;
			this.active.push(owner);
			granted.abort();
			return false;
		});
	}
}
