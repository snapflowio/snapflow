/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const UI_WINDOW =
	'flex overflow-hidden rounded-xl border border-border bg-bg text-left font-[450] text-(--text-primary) text-base tracking-[0.015em] shadow-(--vignette-shadow)';
export const UI_MAIN =
	'@container flex min-w-0 flex-1 flex-col overflow-hidden bg-surface-1 lg:m-2 lg:rounded-2xl lg:border lg:border-(--border-subtle) lg:shadow-xs';
export const UI_TOOLBAR =
	'relative flex min-h-14 shrink-0 items-center justify-between gap-4 border-border border-b px-4 py-3';
export const UI_TOOLBAR_TITLE =
	'min-w-0 whitespace-nowrap text-(--text-primary) text-sm';

const BADGE_BASE =
	'inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 font-medium text-xs tabular-nums';
export const UI_BADGE = {
	neutral: `${BADGE_BASE} bg-(--badge-gray-bg) text-(--badge-gray-text)`,
	success: `${BADGE_BASE} bg-(--badge-success-bg) text-(--badge-success-text)`,
} as const;
export type UiBadgeTone = keyof typeof UI_BADGE;

const CHIP =
	'relative inline-flex h-8 shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 font-[550] text-xs tracking-[0.01em]';
export const UI_CHIP_PRIMARY = `${CHIP} bg-(--accent-fill) text-(--text-on-accent)`;
export const UI_CHIP_SECONDARY = `${CHIP} border border-white/5 bg-surface-5 text-(--text-primary)`;
export const UI_CHIP_ICON = 'size-4';

export const UI_TABLE_HEAD =
	'grid h-[38px] items-center gap-4 border-border border-b px-4 font-normal text-(--text-subtle) text-sm tracking-normal';
export const UI_ROW =
	"relative grid h-[38px] items-center text-(--text-primary) text-sm after:absolute after:right-0 after:bottom-0 after:left-0 after:h-px after:bg-(--border-subtle) after:content-[''] max-[800px]:h-11";
export const UI_ROW_SELECTED = 'bg-surface-3';
export const UI_TABLE_FOOTER =
	'mt-auto flex h-11 shrink-0 items-center justify-between gap-4 border-border border-t px-4 text-(--text-muted) text-sm tabular-nums';

export const UI_SEGMENTED =
	'grid auto-cols-fr grid-flow-col items-center gap-x-1 rounded-full bg-surface-3 p-1';
export const UI_SEGMENT =
	'inline-flex items-center justify-center whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-(--text-subtle) text-xs';
export const UI_SEGMENT_ACTIVE =
	'bg-surface-5 text-(--text-primary) shadow-(--shadow-raised)';

export const UI_SIDEBAR_ITEM =
	'flex h-8 w-full min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap rounded-lg border border-transparent px-2 text-left text-sm';
export const UI_SIDEBAR_ITEM_IDLE = 'text-(--text-subtle)';
export const UI_SIDEBAR_ITEM_ACTIVE =
	'border-(--border-subtle) bg-surface-1 text-(--text-primary) shadow-xs';
export const UI_SIDEBAR_ITEM_ICON = 'size-[15px]';
export const UI_SIDEBAR_ITEM_LABEL = 'ml-2 min-w-0 flex-1 truncate font-medium';
export const UI_SIDEBAR_GROUP_LABEL =
	'whitespace-nowrap px-2 font-medium text-(--text-subtle) text-xs';
export const UI_SIDEBAR_AVATAR =
	'relative flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 font-sans text-(--text-secondary) text-[10px] not-italic ring-1 ring-white/10 ring-inset';
export const UI_KBD =
	'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] bg-surface-5 px-1 font-mono text-(--text-muted) text-[11px] tabular-nums leading-none tracking-normal';
