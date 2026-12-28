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

export interface CursorPageData<TItem> {
	items: TItem[];
	nextCursor: string | null;
}

export class Page<TItem> implements CursorPageData<TItem> {
	public readonly items: TItem[];
	public readonly nextCursor: string | null;

	constructor(
		data: CursorPageData<TItem>,
		private readonly fetchPage: (
			cursor: string | undefined
		) => Promise<CursorPageData<TItem>>
	) {
		this.items = data.items;
		this.nextCursor = data.nextCursor;
	}

	hasNextPage(): boolean {
		return this.nextCursor !== null;
	}

	async nextPage(): Promise<Page<TItem> | undefined> {
		if (this.nextCursor === null) return undefined;
		return new Page(await this.fetchPage(this.nextCursor), this.fetchPage);
	}
}

export class PagePromise<TItem>
	implements PromiseLike<Page<TItem>>, AsyncIterable<TItem>
{
	private firstPage?: Promise<Page<TItem>>;

	constructor(
		private readonly fetchPage: (
			cursor: string | undefined
		) => Promise<CursorPageData<TItem>>
	) {}

	// biome-ignore lint/suspicious/noThenProperty: a page list is awaitable for its first page and iterable for every item
	then<TResult1 = Page<TItem>, TResult2 = never>(
		onfulfilled?:
			| ((value: Page<TItem>) => TResult1 | PromiseLike<TResult1>)
			| null,
		onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
	): Promise<TResult1 | TResult2> {
		this.firstPage ??= this.fetchPage(undefined).then(
			(data) => new Page(data, this.fetchPage)
		);
		return this.firstPage.then(onfulfilled, onrejected);
	}

	async *[Symbol.asyncIterator](): AsyncIterator<TItem> {
		let page: Page<TItem> | undefined = await this;
		while (page) {
			yield* page.items;
			page = await page.nextPage();
		}
	}
}
