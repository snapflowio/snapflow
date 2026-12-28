/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PAGE_METHODS = [
	{ id: 'dashboard', label: 'Dashboard' },
	{ id: 'cli', label: 'CLI' },
	{ id: 'sdk', label: 'SDK' },
] as const;

export type PageMethod = (typeof PAGE_METHODS)[number];
export type PageMethodId = PageMethod['id'];

export const DEFAULT_PAGE_METHOD: PageMethodId = 'dashboard';

export const METHOD_SYNC_KEY = 'method';
export const MINIMUM_PAGE_METHODS = 2;

export const PAGE_METHOD_ORDER: readonly PageMethod[] = PAGE_METHODS.toSorted(
	(left, right) =>
		Number(right.id === DEFAULT_PAGE_METHOD) -
		Number(left.id === DEFAULT_PAGE_METHOD)
);

const PAGE_METHOD_IDS: ReadonlySet<string> = new Set(
	PAGE_METHODS.map(({ id }) => id)
);

export function isPageMethodId(id: string): id is PageMethodId {
	return PAGE_METHOD_IDS.has(id);
}
