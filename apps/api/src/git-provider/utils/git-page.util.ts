/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GIT_PAGE } from '../constants/git-provider.constants';
import type { GitPage } from '../types/git-provider.types';

interface UpstreamPage<Item> {
	items: Item[];
	hasNext: boolean;
}

const NEXT_PAGE_LINK = /\brel="?next"?/;

export function hasNextLink(link: string | null | undefined): boolean {
	return NEXT_PAGE_LINK.test(link ?? '');
}

export function matchesSearch(value: string, search: string | undefined) {
	return !search || value.toLowerCase().includes(search.toLowerCase());
}

export async function collectPage<Item>(
	firstPage: number,
	load: (page: number) => Promise<UpstreamPage<Item>>
): Promise<GitPage<Item>> {
	const items: Item[] = [];
	const lastPage = firstPage + GIT_PAGE.MAXIMUM_REQUESTS - 1;
	for (let page = firstPage; ; page += 1) {
		const upstream = await load(page);
		items.push(...upstream.items);
		if (!upstream.hasNext) return { items, nextPage: null };
		if (items.length >= GIT_PAGE.MINIMUM_ITEMS || page === lastPage) {
			return { items, nextPage: page + 1 };
		}
	}
}

export function slicePage<Item>(items: Item[], page: number): GitPage<Item> {
	const end = page * GIT_PAGE.SIZE;
	return {
		items: items.slice(end - GIT_PAGE.SIZE, end),
		nextPage: end < items.length ? page + 1 : null,
	};
}
