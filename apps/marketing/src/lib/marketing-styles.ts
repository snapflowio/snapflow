/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
export const CONTENT_WIDTH =
	'mx-auto w-[calc(100%-2.5rem)] max-w-300 min-[769px]:w-[90%] min-[1281px]:w-full';
export const SECTION_SPACE = 'py-8 min-[769px]:py-12';
export const SECTION_INSET = 'px-5 min-[769px]:px-8 lg:px-12';
export const PANEL = `${CONTENT_WIDTH} border-border border-y`;
export const PANEL_CELL = 'p-5 min-[769px]:p-8 lg:p-12';
export const SCENE_CELL = 'relative overflow-hidden border-border';
export const MONO_FONT = 'font-mono';
export const DISPLAY_FONT = 'font-heading';
export const DISPLAY_TITLE = `${DISPLAY_FONT} text-balance text-(--text-primary)`;
export const SECTION_TITLE = `${DISPLAY_TITLE} text-[clamp(2.5rem,4vw,3.5rem)] leading-[.92] tracking-[-.03em]`;
export const SECTION_LEAD =
	'text-balance text-base leading-relaxed text-(--text-body)';
export const CARD_TITLE = `${DISPLAY_FONT} heading-xxs leading-tight tracking-[-.02em]`;
export const CARD_BODY = 'text-sm leading-relaxed text-(--text-muted)';
export const MONO_LABEL = `${MONO_FONT} text-xs uppercase tracking-widest`;
export const CARD =
	'rounded-2xl border border-border bg-surface-1 transition-colors duration-(--motion-standard) ease-out hover-hover:border-border-strong hover-hover:bg-surface-3';
export const TEXT_LINK =
	'rounded-sm text-accent underline-offset-4 transition-colors duration-(--motion-quick) hover-hover:underline';
export const MUTED_LINK =
	'rounded-sm transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary)';
export const TEXT_GLOW =
	'[text-shadow:0_0_8px_var(--bg),0_0_16px_var(--bg),0_0_32px_var(--bg),0_0_60px_var(--bg),0_0_100px_var(--bg)]';
export const TAP_TARGET = 'min-h-11 min-w-11';
