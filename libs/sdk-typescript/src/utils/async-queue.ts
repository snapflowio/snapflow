/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export class AsyncQueue<T> implements AsyncIterable<T> {
	private readonly items: T[] = [];
	private waiting?: PromiseWithResolvers<void>;
	private ended = false;
	private failure?: { error: unknown };

	push(item: T): void {
		this.items.push(item);
		this.wake();
	}

	end(): void {
		this.ended = true;
		this.wake();
	}

	fail(error: unknown): void {
		this.failure = { error };
		this.wake();
	}

	async *[Symbol.asyncIterator](): AsyncIterator<T> {
		for (;;) {
			const item = this.items.shift();
			if (item !== undefined) {
				yield item;
				continue;
			}
			if (this.failure) throw this.failure.error;
			if (this.ended) return;
			this.waiting = Promise.withResolvers<void>();
			await this.waiting.promise;
		}
	}

	private wake(): void {
		this.waiting?.resolve();
		this.waiting = undefined;
	}
}
