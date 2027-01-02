/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export interface PageBack {
	label: string;
	href: string;
}

export const PAGE_BODY_SCROLL_CLASS =
	'flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-y-contain p-4 outline-none focus-visible:focus-ring-inset';

export const PAGE_COLUMN_CLASS =
	'mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-4';

export const PAGE_FILL_COLUMN_CLASS = `${PAGE_COLUMN_CLASS} flex-1`;

export const PAGE_TOOLBAR_CLASS =
	'relative flex min-h-14 shrink-0 items-center justify-between gap-4 border-border border-b px-4 py-3';

export const PAGE_TITLE_CLASS =
	'min-w-0 truncate heading-xs text-(--text-primary)';

export const PAGE_TOOLBAR_TITLE_CLASS =
	'min-w-0 whitespace-nowrap text-(--text-primary) text-sm';
