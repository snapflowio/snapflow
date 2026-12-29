/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

export const SIDEBAR_WIDTH = {
	DESKTOP: 228,
	COLLAPSED: 52,
	MOBILE: 288,
	HIDDEN: 0,
} as const;

export const SIDEBAR_OPEN_STORAGE_KEY = 'snapflow-sidebar-open';
export const SIDEBAR_COLLAPSIBLE = 'icon';
export const SIDEBAR_STATE = {
	EXPANDED: 'expanded',
	COLLAPSED: 'collapsed',
} as const;
export const SIDEBAR_SHORTCUT = ['mod', 'B'] as const;
export const SIDEBAR_KEYSHORTCUTS = 'Meta+B Control+B';
export const SIDEBAR_NAVIGATION_ID = 'app-navigation';
export const SIDEBAR_FIND_SHORTCUT = ['mod', 'K'] as const;
export const SIDEBAR_FIND_KEYSHORTCUTS = 'Meta+K Control+K';

const SIDEBAR_BALANCE_REFRESH_MINUTES = 5;
export const SIDEBAR_BALANCE_REFRESH_MS =
	SIDEBAR_BALANCE_REFRESH_MINUTES * MILLISECONDS_PER_MINUTE;

export const SIDEBAR_KEEP_OPEN_ATTRIBUTE = 'data-sidebar-keep-open';
export const SIDEBAR_CURRENT_SELECTOR = '[data-sidebar-current]';

export const SIDEBAR_COLLAPSED_FADE_CLASS =
	'transition-opacity duration-(--motion-standard) ease-(--ease-standard) in-data-[collapsible=icon]:opacity-0 motion-reduce:transition-none';

const SIDEBAR_INTERACTIVE_CLASS =
	'cursor-pointer rounded-lg outline-none transition-colors duration-(--motion-quick) focus-visible:focus-ring-inset';
export const SIDEBAR_IDLE_CLASS =
	'text-(--text-muted) hover-hover:bg-surface-hover hover-hover:text-(--text-primary) data-[state=open]:bg-surface-hover data-[state=open]:text-(--text-primary)';
export const SIDEBAR_CURRENT_CLASS = 'text-(--text-primary)';

export const SIDEBAR_ROW_CLASS = `relative flex h-(--sidebar-row) w-full min-w-0 shrink-0 items-center gap-(--sidebar-gap) overflow-hidden whitespace-nowrap px-(--sidebar-inset) text-left font-medium text-sm ${SIDEBAR_INTERACTIVE_CLASS}`;
export const SIDEBAR_SUB_ROW_CLASS = `${SIDEBAR_ROW_CLASS} pl-(--sidebar-label-start)`;
export const SIDEBAR_ACTION_CLASS = `flex size-(--sidebar-row) shrink-0 items-center justify-center ${SIDEBAR_INTERACTIVE_CLASS} ${SIDEBAR_IDLE_CLASS}`;
export const SIDEBAR_ICON_CLASS = 'size-(--sidebar-icon) shrink-0';
export const SIDEBAR_CURRENT_ICON_CLASS = `${SIDEBAR_ICON_CLASS} text-(--accent)`;
export const SIDEBAR_LABEL_CLASS = `min-w-0 flex-1 truncate ${SIDEBAR_COLLAPSED_FADE_CLASS}`;

export const SIDEBAR_GROUPS_CLASS =
	'relative flex w-full flex-col gap-5 in-data-[collapsible=icon]:gap-0.5';
export const SIDEBAR_LIST_CLASS = 'flex w-full min-w-0 flex-col gap-0.5';
export const SIDEBAR_SUB_LIST_CLASS = `relative pt-0.5 ${SIDEBAR_LIST_CLASS}`;
export const SIDEBAR_SUB_GUIDE_CLASS =
	'pointer-events-none absolute top-0.5 bottom-0 left-[calc(var(--sidebar-row)/2)] z-1 w-px bg-border-strong';
export const SIDEBAR_SUB_COLLAPSIBLE_CLASS =
	'overflow-hidden in-data-[collapsible=icon]:hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down';
export const SIDEBAR_GROUP_HEADING_CLASS =
	'relative mb-0.5 flex h-(--sidebar-row) items-center px-(--sidebar-inset) in-data-[collapsible=icon]:h-4';
export const SIDEBAR_GROUP_LABEL_CLASS = `truncate text-(--text-subtle) text-xs ${SIDEBAR_COLLAPSED_FADE_CLASS}`;
export const SIDEBAR_GROUP_DIVIDER_CLASS =
	'pointer-events-none absolute inset-x-(--sidebar-inset) top-1/2 h-px bg-border opacity-0 transition-opacity duration-(--motion-standard) ease-(--ease-standard) in-data-[collapsible=icon]:opacity-100 motion-reduce:transition-none';
export const SIDEBAR_MARKER_CLASS =
	'pointer-events-none absolute inset-x-0 top-0 rounded-lg bg-surface-active';
export const SIDEBAR_MARKER_MOTION_CLASS =
	'transition-[translate,height] duration-(--motion-standard) ease-(--ease-standard)';

export const SIDEBAR_MENU_ITEM_CLASS = '[&_svg]:size-4';
export const SIDEBAR_MENU_CONTENT_CLASS =
	'max-h-(--bits-dropdown-menu-content-available-height) min-w-60 max-w-[calc(100vw-24px)]';
export const SIDEBAR_MENU_ICON_SLOT_CLASS =
	'flex size-6 shrink-0 items-center justify-center';
export const SIDEBAR_AVATAR_CLASS =
	'relative flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 font-sans not-italic text-(--text-secondary) text-[10px] ring-1 ring-white/10 ring-inset';
export const ORG_SEARCH_THRESHOLD = 5;
