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

export interface FollowOptions {
	signal?: AbortSignal;
}

export class Followable<TSnapshot, TItem>
	implements PromiseLike<TSnapshot>, AsyncIterable<TItem>
{
	private snapshot?: Promise<TSnapshot>;

	constructor(
		private readonly read: () => Promise<TSnapshot>,
		private readonly follow: () => AsyncIterable<TItem>
	) {}

	// biome-ignore lint/suspicious/noThenProperty: awaiting reads the current output, iterating follows it live
	then<TResult1 = TSnapshot, TResult2 = never>(
		onfulfilled?:
			| ((value: TSnapshot) => TResult1 | PromiseLike<TResult1>)
			| null,
		onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
	): Promise<TResult1 | TResult2> {
		this.snapshot ??= this.read();
		return this.snapshot.then(onfulfilled, onrejected);
	}

	[Symbol.asyncIterator](): AsyncIterator<TItem> {
		return this.follow()[Symbol.asyncIterator]();
	}
}
