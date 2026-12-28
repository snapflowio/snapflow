/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const SIDEBAR_WIDTH = {
	DESKTOP: 224,
	COLLAPSED: 64,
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

export const SIDEBAR_COLLAPSED_FADE_CLASS =
	'transition-opacity duration-(--motion-standard) ease-(--ease-standard) in-data-[collapsible=icon]:opacity-0 motion-reduce:transition-none';
export const SIDEBAR_LIST_CLASS = 'flex w-full min-w-0 flex-col gap-0.5';
export const SIDEBAR_KEEP_OPEN_ATTRIBUTE = 'data-sidebar-keep-open';
export const SIDEBAR_ITEM_CLASS =
	'flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 overflow-hidden whitespace-nowrap rounded-lg border border-transparent px-2 text-left text-sm outline-none transition-colors duration-(--motion-quick) focus-visible:focus-ring-inset';
export const SIDEBAR_ITEM_IDLE_CLASS =
	'text-(--text-subtle) hover-hover:text-(--text-secondary)';
export const SIDEBAR_ITEM_ACTIVE_CLASS =
	'border-(--border-subtle) bg-surface-1 text-(--text-primary) shadow-xs';
export const SIDEBAR_SEARCH_ROW_CLASS =
	'hover-hover:bg-surface-1 in-data-[collapsible=icon]:w-8';
export const SIDEBAR_ITEM_MARKED_CLASS = 'text-(--text-primary)';
export const SIDEBAR_ITEM_ICON_CLASS = 'size-[15px] shrink-0';
export const SIDEBAR_ITEM_LABEL_CLASS = `ml-2 min-w-0 flex-1 truncate font-medium ${SIDEBAR_COLLAPSED_FADE_CLASS}`;
export const SIDEBAR_COUNT_CLASS = SIDEBAR_COLLAPSED_FADE_CLASS;
export const SIDEBAR_SUB_LIST_CLASS =
	'relative mx-3.5 my-2 flex min-w-0 translate-x-px flex-col gap-y-2 border-border border-l px-2.5 py-0.5';
export const SIDEBAR_SUB_COLLAPSIBLE_CLASS =
	'overflow-hidden in-data-[collapsible=icon]:hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down';
export const SIDEBAR_SUB_ITEM_CLASS =
	'ml-4 inline-flex rounded-sm font-medium text-sm outline-none transition-colors duration-(--motion-quick) focus-visible:focus-ring';
export const SIDEBAR_SUB_ITEM_CURRENT_CLASS = 'text-(--text-primary)';
export const SIDEBAR_SUB_ITEM_IDLE_CLASS =
	'text-(--text-subtle) hover-hover:text-(--text-secondary)';
export const SIDEBAR_SUB_MARKER_CLASS =
	'pointer-events-none absolute top-0 -left-px w-px bg-(--text-primary)';
export const SIDEBAR_SUB_MARKER_MOTION_CLASS =
	'transition-[translate,height] duration-(--motion-standard) ease-(--ease-standard)';
export const SIDEBAR_SUB_CURRENT_SELECTOR = '[data-sub-current]';
export const SIDEBAR_NAV_ITEM_HEIGHT_CLASS = 'h-7 max-md:h-9';
export const SIDEBAR_PANE_TITLE_CLASS = `min-w-0 truncate px-2 pt-2 font-semibold text-(--text-primary) text-sm ${SIDEBAR_COLLAPSED_FADE_CLASS}`;
export const SIDEBAR_PANE_CURRENT_SELECTOR = '[data-pane-current]';
export const SIDEBAR_PANE_MARKER_CLASS =
	'pointer-events-none absolute inset-x-0 top-0 rounded-lg border border-(--border-subtle) bg-surface-1 shadow-xs';
export const SIDEBAR_GROUP_HEADING_CLASS =
	'relative flex h-5 items-center px-2';
export const SIDEBAR_GROUP_LABEL_CLASS = `whitespace-nowrap font-medium text-(--text-subtle) text-xs ${SIDEBAR_COLLAPSED_FADE_CLASS}`;
export const SIDEBAR_GROUP_DIVIDER_CLASS =
	'pointer-events-none absolute inset-x-2 top-1/2 h-px bg-border opacity-0 transition-opacity duration-(--motion-standard) ease-(--ease-standard) in-data-[collapsible=icon]:opacity-100 motion-reduce:transition-none';
export const SIDEBAR_DIVIDER_CLASS = 'h-px w-full shrink-0 bg-border';
export const SIDEBAR_FOOTER_LINK_CLASS =
	'flex h-7 min-w-0 cursor-pointer items-center gap-2 overflow-hidden whitespace-nowrap rounded-lg px-2 border border-transparent text-(--text-subtle) text-sm outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-secondary) focus-visible:focus-ring';
export const SIDEBAR_FOOTER_ICON_CLASS = 'size-[15px] shrink-0';
export const SIDEBAR_FOOTER_LABEL_CLASS = `ml-2 font-medium ${SIDEBAR_COLLAPSED_FADE_CLASS}`;
export const SIDEBAR_MENU_ITEM_CLASS = '[&_svg]:size-4';
export const SIDEBAR_MENU_TRIGGER_CLASS = `${SIDEBAR_ITEM_CLASS} shrink-0 px-1 text-(--text-primary) hover-hover:bg-surface-1 data-[state=open]:bg-surface-1`;
export const SIDEBAR_MENU_CONTENT_CLASS =
	'max-h-(--bits-dropdown-menu-content-available-height) w-(--bits-dropdown-menu-anchor-width) min-w-56 max-w-[calc(100vw-24px)]';
export const SIDEBAR_MENU_ICON_SLOT_CLASS =
	'flex size-6 shrink-0 items-center justify-center';
export const SIDEBAR_AVATAR_CLASS =
	'relative flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 font-sans not-italic text-(--text-secondary) text-[10px] ring-1 ring-white/10 ring-inset';
export const ORG_SEARCH_THRESHOLD = 5;
