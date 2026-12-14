/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Logger } from '@nestjs/common';
import {
	type FullJitterBackoff,
	fullJitterBackoffMilliseconds,
} from '../../common/utils/concurrency/full-jitter-backoff.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { NETWORKING_RECONCILIATION } from '../../networking/constants/networking.constants';

const COLD_LOAD_BACKOFF: FullJitterBackoff = {
	baseMilliseconds: NETWORKING_RECONCILIATION.baseRetryDelayMilliseconds,
	capMilliseconds: NETWORKING_RECONCILIATION.maximumRetryDelayMilliseconds,
};

interface ColdLoadFailure {
	error: unknown;
	attempts: number;
	retryAt: number;
}

export class RefreshingValue<Value> {
	private readonly logger = new Logger(RefreshingValue.name);
	private current: { value: Value; expiresAt: number } | null = null;
	private failure: ColdLoadFailure | null = null;
	private loading: Promise<Value> | null = null;

	constructor(
		private readonly description: string,
		private readonly load: () => Promise<Value>,
		private readonly lifetimeMilliseconds: number
	) {}

	get(): Promise<Value> {
		if (!this.current) {
			if (this.failure && this.coolingDown(this.failure)) {
				return Promise.reject(this.failure.error);
			}
			return this.refresh();
		}
		this.revalidateIfExpired();
		return Promise.resolve(this.current.value);
	}

	peek(): Value | null {
		if (!this.current) {
			if (!this.failure || !this.coolingDown(this.failure)) this.revalidate();
			return null;
		}
		this.revalidateIfExpired();
		return this.current.value;
	}

	private coolingDown(failure: ColdLoadFailure): boolean {
		return Date.now() < failure.retryAt;
	}

	private revalidateIfExpired(): void {
		if (this.current && Date.now() >= this.current.expiresAt) {
			this.revalidate();
		}
	}

	private revalidate(): void {
		this.refresh().catch((error: unknown) => {
			this.logger.warn(
				`Could not load ${this.description}: ${errorMessage(error)}`
			);
		});
	}

	private refresh(): Promise<Value> {
		this.loading ??= this.reload().finally(() => {
			this.loading = null;
		});
		return this.loading;
	}

	private async reload(): Promise<Value> {
		try {
			const value = await this.load();
			this.current = {
				value,
				expiresAt: Date.now() + this.lifetimeMilliseconds,
			};
			this.failure = null;
			return value;
		} catch (error) {
			if (!this.current) {
				const attempts = this.failure?.attempts ?? 0;
				this.failure = {
					error,
					attempts: attempts + 1,
					retryAt:
						Date.now() +
						fullJitterBackoffMilliseconds(attempts, COLD_LOAD_BACKOFF),
				};
				throw error;
			}
			this.logger.warn(
				`Could not refresh ${this.description}; keeping the last value: ${errorMessage(error)}`
			);
			this.current = {
				...this.current,
				expiresAt: Date.now() + this.lifetimeMilliseconds,
			};
			return this.current.value;
		}
	}
}
