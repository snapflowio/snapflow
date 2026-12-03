/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const UI_PANEL =
	'overflow-hidden rounded-xl border border-border bg-surface-1 text-left text-sm text-(--text-secondary) tracking-normal shadow-(--vignette-shadow)';
export const UI_PANEL_HEADER =
	'flex h-12 items-center justify-between gap-3 border-border border-b px-4';
export const UI_PANEL_TITLE =
	'truncate font-medium text-(--text-primary) text-sm';
export const UI_LABEL = 'text-(--text-muted) text-xs';
export const UI_VALUE = 'text-(--text-primary) text-sm tabular-nums';
export const UI_MONO = 'font-mono text-xs tracking-normal';
export const UI_TILE_ICON =
	'flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-(--text-secondary)';

const BADGE_BASE =
	'inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[0.5em] px-[0.5em] py-[0.2em] font-medium text-xs tabular-nums';
export const UI_BADGE = {
	neutral: `${BADGE_BASE} bg-(--badge-gray-bg) text-(--badge-gray-text)`,
	success: `${BADGE_BASE} bg-(--badge-success-bg) text-(--badge-success-text)`,
	warning: `${BADGE_BASE} bg-(--badge-amber-bg) text-(--badge-amber-text)`,
	error: `${BADGE_BASE} bg-(--badge-error-bg) text-(--badge-error-text)`,
	accent: `${BADGE_BASE} bg-accent-fill/16 text-accent`,
	outline: `${BADGE_BASE} border border-border text-(--text-tertiary)`,
} as const;
export type UiBadgeTone = keyof typeof UI_BADGE;
export const UI_BADGE_DOT = 'size-1.5 shrink-0 rounded-full bg-current';

export const UI_PILL_BUTTON =
	'inline-flex h-8 shrink-0 items-center justify-center rounded-full bg-accent-fill px-3.5 font-[550] text-(--text-on-accent) text-xs tracking-[0.01em]';
export const UI_PILL_BUTTON_QUIET =
	'inline-flex h-8 shrink-0 items-center justify-center rounded-full border border-white/5 bg-surface-5 px-3.5 font-[550] text-(--text-primary) text-xs tracking-[0.01em]';
export const UI_ROW =
	'grid items-center border-border border-b transition-colors duration-(--motion-quick) last:border-b-0 hover-hover:bg-surface-hover';
export const UI_ROW_SELECTED = 'bg-surface-3 hover-hover:bg-surface-3';
export const UI_KEY_VALUE_ROW =
	'flex h-11 items-center justify-between gap-3 px-4';
export const UI_FIELD =
	'flex h-10 min-w-0 items-center justify-between gap-3 rounded-xl border border-border bg-surface-3 px-3 text-(--text-primary) text-sm shadow-(--shadow-subtle)';
export const UI_SEGMENTED =
	'grid h-8 auto-cols-fr grid-flow-col items-center gap-1 rounded-full bg-surface-3 p-1 text-xs';
export const UI_SEGMENT =
	'flex h-full items-center justify-center whitespace-nowrap rounded-full px-3 font-medium text-(--text-subtle)';
export const UI_SEGMENT_ACTIVE =
	'bg-surface-5 text-(--text-primary) shadow-(--shadow-raised)';
export const UI_METER = 'h-1.5 overflow-hidden rounded-full bg-surface-5';
export const UI_METER_FILL = 'block h-full rounded-full bg-accent-fill';
export const UI_SWITCH =
	'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-accent-fill p-0.5';
export const UI_SWITCH_THUMB =
	'ml-auto size-4 rounded-full bg-(--text-on-accent)';

export const BENTO_GRID = 'grid grid-cols-1 gap-3 md:grid-cols-12';
export const BENTO_CARD =
	'relative flex flex-col overflow-hidden rounded-2xl border border-border bg-surface-1 transition-colors duration-(--motion-quick) hover-hover:border-border-strong';
export const BENTO_TEXT = 'flex flex-col gap-3 p-6 md:p-8';
export const BENTO_VIGNETTE = 'mx-6 mt-auto mb-6 md:mx-8 md:mb-8';
export const BENTO_LIST =
	'divide-y divide-border overflow-hidden rounded-lg border border-border bg-bg text-sm tracking-normal';
export const BENTO_LIST_ROW =
	'flex h-12 items-center justify-between gap-3 px-3.5 text-(--text-secondary)';
export const BENTO_TITLE =
	'm-0 text-balance font-medium text-(--text-primary) text-2xl leading-tight tracking-[-0.02em]';
