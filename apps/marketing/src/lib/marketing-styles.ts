/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
export const PAGE_CONTAINER = 'mx-auto w-full max-w-page px-gutter';
export const SECTION = 'relative py-section';
export const RULED_SECTION = `${SECTION} before:absolute before:inset-x-0 before:top-0 before:mx-auto before:h-px before:w-[calc(100%-2*var(--spacing-gutter))] before:max-w-[calc(var(--container-page)-2*var(--spacing-gutter))] before:bg-border`;
export const SPLIT_GRID = 'grid gap-16 lg:grid-cols-12 lg:gap-x-12';
export const STAGE_FRAME =
	'relative isolate overflow-hidden rounded-2xl border border-border';
export const SCENE_FRAME = `${STAGE_FRAME} bg-bg`;
export const DISPLAY = 'text-balance font-medium text-display';
export const HEADING = 'text-balance font-medium text-heading';
export const LEAD = 'max-w-measure text-lead text-(--text-secondary)';
export const ITEM_TITLE = 'font-medium text-item text-(--text-primary)';
export const BODY = 'text-base leading-relaxed text-(--text-secondary)';
export const META = 'text-meta text-(--text-muted)';
export const MONO_FONT = 'font-mono';
export const TEXT_LINK =
	'rounded-sm text-accent underline-offset-4 transition-colors duration-(--motion-quick) hover-hover:underline';
export const MUTED_LINK =
	'rounded-sm transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary)';
export const TEXT_SCRIM =
	'pointer-events-none absolute top-1/2 left-1/2 -z-1 h-[150%] w-[140%] -translate-1/2 bg-[radial-gradient(ellipse,var(--bg)_35%,transparent_70%)] opacity-85 blur-xl';
export const TAP_TARGET = 'min-h-11 min-w-11';
export const HEADING_GAP = 'mt-8';
export const ACTIONS_GAP = 'mt-10';
export const VISUAL_GAP = 'mt-16 md:mt-24';
export const LIST_GAP = 'gap-x-12 gap-y-12';

export const ISLAND_VISIBLE = { rootMargin: '600px' } as const;
