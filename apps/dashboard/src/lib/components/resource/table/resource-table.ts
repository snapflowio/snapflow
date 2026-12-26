/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ColumnVisibilityState } from '@tanstack/svelte-table';

export const EMPTY_CELL_PLACEHOLDER = '—';

export type ResourceColumnVariant = 'data' | 'actions' | 'selection';
export type ResourceColumnAlign = 'start' | 'end';

export type ResourceTableBreakpoint = 'md' | 'lg' | 'xl' | '2xl' | '3xl';

const RESOURCE_TABLE_BREAKPOINT_PX: Record<ResourceTableBreakpoint, number> = {
	md: 640,
	lg: 768,
	xl: 920,
	'2xl': 1024,
	'3xl': 1200,
};

export interface ResourceColumnMeta {
	variant?: ResourceColumnVariant;
	widthMultiplier?: number;
	width?: number;
	grow?: number;
	align?: ResourceColumnAlign;
	visibleFrom?: ResourceTableBreakpoint;
	compact?: boolean;
}

export interface ResourceColumnLayout extends ResourceColumnMeta {
	id: string;
}

export interface ResourceCell {
	label?: string | null;
	sublabel?: string | null;
}

const ACTION_COLUMN_WIDTH = '3.5rem';
export const QUICK_ACTION_COLUMN_PX = 88;
const SELECTION_COLUMN_WIDTH = '3.25rem';
const LEADING_COLUMN_WEIGHT = 2.5;
const LEADING_COLUMN_MIN_WIDTH = '10rem';
const COMPACT_DATA_COLUMN_COUNT = 2;
const COMPACT_COLUMN_MAX_WIDTH_PX = 144;
export const RESOURCE_TABLE_SELECTION_CELL_SELECTOR = '[data-row-select]';
export const RESOURCE_TABLE_SELECT_KEY = ' ';

export const resourceTableRowClass =
	"group/row group/row-actions relative grid w-full outline-none transition-colors focus-visible:focus-ring-inset duration-(--motion-quick) after:absolute after:right-0 after:bottom-0 after:left-0 after:h-px after:content-['']";
export const resourceTableRowDimmedClass = 'opacity-40';

export const RESOURCE_TABLE_CLASS = {
	frame: 'rounded-2xl border border-border',
	header: 'grid border-border border-b bg-surface-3',
	headerCell: 'flex h-12 min-w-0 items-center text-left table-head',
	rowLine: 'after:bg-border last:after:hidden',
	rowIdle:
		'focus-visible:bg-surface-5/50 hover-hover:bg-surface-5/50 [&_td]:text-(--text-primary)',
	rowSelected: 'bg-surface-5 [&_td]:text-(--text-primary)',
	cell: 'flex min-h-[53px] min-w-0 items-center gap-2 py-4 text-sm',
} as const;

const DATA_CELL_CONTAINMENT_CLASS = 'overflow-hidden *:min-w-0 *:max-w-full';

export function resourceCellPaddingClass(layout: ResourceColumnLayout): string {
	if (layout.variant === 'actions') return 'justify-end px-2 last:pr-3';
	return layout.align === 'end'
		? `justify-end px-4 text-right tabular-nums ${DATA_CELL_CONTAINMENT_CLASS}`
		: `px-4 ${DATA_CELL_CONTAINMENT_CLASS}`;
}

function isDataColumn(layout: ResourceColumnLayout): boolean {
	return layout.variant !== 'actions' && layout.variant !== 'selection';
}

function leadingColumn(
	layouts: readonly ResourceColumnLayout[]
): ResourceColumnLayout | undefined {
	const dataColumns = layouts.filter(isDataColumn);
	return dataColumns.find(({ width }) => width === undefined) ?? dataColumns[0];
}

function columnTrack(
	layout: ResourceColumnLayout,
	isLeading: boolean,
	compact: boolean
): string {
	const fillsCompactRow = compact && isLeading;
	if (layout.width !== undefined && !fillsCompactRow) {
		return `${compact ? Math.min(layout.width, COMPACT_COLUMN_MAX_WIDTH_PX) : layout.width}px`;
	}
	if (layout.variant === 'actions') return ACTION_COLUMN_WIDTH;
	if (layout.variant === 'selection') return SELECTION_COLUMN_WIDTH;
	const minWidth = isLeading && !compact ? LEADING_COLUMN_MIN_WIDTH : '0';
	if (layout.grow !== undefined) {
		return `minmax(${minWidth}, ${layout.grow}fr)`;
	}
	const weight =
		(isLeading ? LEADING_COLUMN_WEIGHT : 1) * (layout.widthMultiplier ?? 1);
	return `minmax(${minWidth}, ${weight}fr)`;
}

export function buildGridTemplateColumns(
	layouts: readonly ResourceColumnLayout[],
	compact = false
): string {
	const leading = leadingColumn(layouts);
	return layouts
		.map((layout) => columnTrack(layout, layout === leading, compact))
		.join(' ');
}

function compactColumnVisibility(
	layouts: readonly ResourceColumnLayout[]
): ColumnVisibilityState {
	const dataColumns = layouts.filter(isDataColumn);
	const leading = leadingColumn(layouts);
	const prioritized = dataColumns.filter(
		(layout) => layout === leading || layout.compact === true
	);
	const shown =
		prioritized.length > 1
			? prioritized
			: dataColumns
					.filter(
						(layout) => layout === leading || layout.visibleFrom === undefined
					)
					.slice(0, COMPACT_DATA_COLUMN_COUNT);
	const hidden = layouts.filter(
		(layout) =>
			layout.variant === 'selection' ||
			(isDataColumn(layout) && !shown.includes(layout))
	);
	return Object.fromEntries(
		hidden.map((layout) => [layout.id, false] as const)
	);
}

function fitsTableWidth(
	layout: ResourceColumnLayout,
	tableWidth: number
): boolean {
	return (
		layout.visibleFrom === undefined ||
		tableWidth >= RESOURCE_TABLE_BREAKPOINT_PX[layout.visibleFrom]
	);
}

export function resourceColumnVisibility(
	layouts: readonly ResourceColumnLayout[],
	tableWidth: number,
	compact: boolean
): ColumnVisibilityState {
	if (compact) return compactColumnVisibility(layouts);
	return Object.fromEntries(
		layouts
			.filter((layout) => !fitsTableWidth(layout, tableWidth))
			.map((layout) => [layout.id, false] as const)
	);
}
