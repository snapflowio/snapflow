/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';

export class RefreshingValue<Value> {
	private readonly logger = new Logger(RefreshingValue.name);
	private current: { value: Value; expiresAt: number } | null = null;
	private loading: Promise<Value> | null = null;

	constructor(
		private readonly description: string,
		private readonly load: () => Promise<Value>,
		private readonly lifetimeMilliseconds: number
	) {}

	get(): Promise<Value> {
		if (!this.current) return this.refresh();
		this.revalidateIfExpired();
		return Promise.resolve(this.current.value);
	}

	peek(): Value | null {
		if (!this.current) {
			this.revalidate();
			return null;
		}
		this.revalidateIfExpired();
		return this.current.value;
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
			return value;
		} catch (error) {
			if (!this.current) throw error;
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
