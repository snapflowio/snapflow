/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const CROSSHAIR =
	'pointer-events-none absolute size-3 bg-[linear-gradient(currentColor,currentColor)_center/1px_100%_no-repeat,linear-gradient(currentColor,currentColor)_center/100%_1px_no-repeat]';
export const CROSSHAIR_CORNERS = [
	'-top-1.5 -left-1.5',
	'-top-1.5 -right-1.5',
	'-bottom-1.5 -left-1.5',
	'-right-1.5 -bottom-1.5',
] as const;
export const RULER =
	'pointer-events-none h-3 bg-[repeating-linear-gradient(to_right,currentColor_0_1px,transparent_1px_80px),repeating-linear-gradient(to_right,currentColor_0_1px,transparent_1px_8px)] bg-[length:100%_100%,100%_45%] bg-bottom bg-no-repeat';
export const CONSOLE_PANEL =
	'relative rounded-xl border border-border bg-terminal-screen';
export const BENTO_GRID =
	'grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-3';
export const BENTO_TILE = 'relative flex flex-col bg-bg';
export const STATUS_TEXT = 'font-mono text-[.75rem] text-(--text-muted)';
