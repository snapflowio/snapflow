<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
export type StatGroupColumns = 1 | 2 | 3 | 4;
export type StatGroupVariant = 'framed' | 'plain';

const FRAMED_COLUMNS_CLASS: Record<StatGroupColumns, string> = {
	1: '',
	2: '@lg/stats:grid-cols-2',
	3: '@lg/stats:grid-cols-2 @3xl/stats:grid-cols-3',
	4: '@lg/stats:grid-cols-2 @4xl/stats:grid-cols-4',
};
const PLAIN_COLUMNS_CLASS: Record<StatGroupColumns, string> = {
	1: '',
	2: 'grid-cols-2',
	3: 'grid-cols-2 @lg/stats:grid-cols-3',
	4: 'grid-cols-2 @2xl/stats:grid-cols-4',
};
const TALL_CELL_CLASS = '@3xl/stats:[&>*]:min-h-80';
const SINGLE_COLUMN = 1;
const PAIRED_COLUMNS = 2;
const TRIPLE_COLUMNS = 3;
const QUAD_COLUMNS = 4;

export function statColumns(count: number): StatGroupColumns {
	if (count <= SINGLE_COLUMN) return SINGLE_COLUMN;
	if (count === PAIRED_COLUMNS) return PAIRED_COLUMNS;
	if (count === QUAD_COLUMNS) return QUAD_COLUMNS;
	return TRIPLE_COLUMNS;
}
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import { cn } from '#lib/utils/utils.ts';

interface StatGroupProps {
	label?: string;
	columns?: StatGroupColumns;
	variant?: StatGroupVariant;
	tall?: boolean;
	class?: ClassValue;
	children: Snippet;
}

let {
	label,
	columns = TRIPLE_COLUMNS,
	variant = 'framed',
	tall = false,
	class: className,
	children,
}: StatGroupProps = $props();
</script>

{#if variant === 'framed'}
	<section
		aria-label={label}
		data-stat-group="framed"
		class={cn('@container/stats min-w-0 shrink-0', className)}
	>
		<div
			class={cn(
				'grid grid-cols-1 gap-3 md:gap-4 [&>*]:overflow-hidden [&>*]:rounded-2xl [&>*]:border [&>*]:border-border [&>*]:bg-surface-1 [&>*]:p-5 md:[&>*]:p-6',
				FRAMED_COLUMNS_CLASS[columns],
				tall && TALL_CELL_CLASS
			)}
		>
			{@render children()}
		</div>
	</section>
{:else}
	<section
		aria-label={label}
		data-stat-group="plain"
		class={cn('@container/stats min-w-0', className)}
	>
		<div
			class={cn(
				'grid gap-x-6 gap-y-4 [&>*]:border-border-strong [&>*]:border-t [&>*]:pt-3',
				PLAIN_COLUMNS_CLASS[columns]
			)}
		>
			{@render children()}
		</div>
	</section>
{/if}
