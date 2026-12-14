/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SITE_NAV_LINK =
	'rounded-sm text-meta text-(--text-muted) no-underline transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) aria-[current=page]:text-(--text-primary)';

export const MOBILE_NAV_LINK =
	'flex min-h-11 items-center rounded-sm text-lg font-medium text-(--text-primary) no-underline transition-colors duration-(--motion-quick) hover-hover:text-(--text-secondary)';

export const PILL_LINK =
	'flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent px-3 py-1 text-base text-(--text-tertiary) no-underline transition-[color,background-color,border-color] duration-(--motion-standard) hover-hover:text-(--text-primary) aria-[current=page]:border-white/5 aria-[current=page]:bg-white/5 aria-[current=page]:text-(--text-primary)';

export const OUTLINE_ACTIONS =
	'inline-flex h-9 shrink-0 items-center overflow-hidden rounded-full border border-border';

export const OUTLINE_ACTION =
	'inline-flex h-full cursor-pointer items-center justify-center whitespace-nowrap border-0 bg-transparent text-sm font-medium tracking-[0.01em] text-(--text-primary) transition-colors duration-(--motion-quick) hover-hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--focus-ring)';

export const MENU_SURFACE =
	'rounded-2xl border border-border bg-surface-1 p-1.5 text-(--text-body) shadow-(--shadow-overlay)';

export const MENU_ITEM =
	'flex h-9 items-center rounded-xl px-3 text-sm text-(--text-secondary) no-underline transition-colors duration-(--motion-quick) hover-hover:bg-white/5 hover-hover:text-(--text-primary)';
