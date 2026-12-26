<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { BarChartVariant } from './bar-chart-option.ts';
import { CHART_COMPACT_HEIGHT_PX, CHART_HEIGHT_PX } from './chart-layout.ts';

const BAR_TOKEN = 'var(--chart-primary)';
const HIGHLIGHT_TOKEN = 'var(--chart-highlight)';
const AXIS_TOKEN = 'var(--text-subtle)';
const GRID_TOKEN = 'var(--chart-axis)';

const VARIANT_HEIGHT_PX: Record<BarChartVariant, number> = {
	default: CHART_HEIGHT_PX,
	compact: CHART_COMPACT_HEIGHT_PX,
};
</script>

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import { prefersReducedMotion } from 'svelte/motion';
import {
	type BarChartPalette,
	type BarChartPoint,
	buildBarChartOption,
} from './bar-chart-option.ts';
import { readCssColor } from './chart-config.ts';
import ChartGhostGrid from './chart-ghost-grid.svelte';
import EChart from './echart.svelte';

interface BarChartProps {
	data: readonly BarChartPoint[];
	highlightIndex?: number | null;
	loading?: boolean;
	label: string;
	variant?: BarChartVariant;
	xFormat?: (label: string, index: number) => string;
	yFormat?: (value: number) => string;
	valueFormat?: (value: number) => string;
	onHover?: (point: BarChartPoint | null, index: number | null) => void;
	class?: ClassValue;
}

let {
	data,
	highlightIndex = null,
	loading = false,
	label,
	variant = 'default',
	xFormat,
	yFormat,
	valueFormat = yFormat ?? String,
	onHover,
	class: className,
}: BarChartProps = $props();

let palette = $state.raw<BarChartPalette>();
let hoverIndex = $state<number | null>(null);

const option = $derived(
	palette &&
		buildBarChartOption({
			data,
			palette,
			variant,
			animate: !prefersReducedMotion.current,
			highlightIndex,
			hoverIndex,
			xFormat,
			yFormat,
		})
);

function resolvePalette(node: HTMLElement): void {
	palette = {
		bar: readCssColor(node, BAR_TOKEN),
		highlight: readCssColor(node, HIGHLIGHT_TOKEN),
		axis: readCssColor(node, AXIS_TOKEN),
		grid: readCssColor(node, GRID_TOKEN),
	};
}

function pointText(index: number): string {
	const point = data[index];
	return point
		? `${xFormat?.(point.label, index) || point.label}: ${valueFormat(point.value)}`
		: '';
}

function handleHover(index: number | null): void {
	hoverIndex = index;
	onHover?.(index === null ? null : (data[index] ?? null), index);
}
</script>

<figure
	{@attach resolvePalette}
	aria-label={label}
	class={['relative m-0 w-full', className]}
	style:height={`${VARIANT_HEIGHT_PX[variant]}px`}
>
	{#if loading}
		<ChartGhostGrid />
	{:else if option}
		<EChart
			{option}
			cursor={{ label, count: data.length, valueText: pointText }}
			onHoverIndex={handleHover}
			class="h-full w-full"
		/>
		<div class="sr-only">
			<table>
				<caption>
					{label}
				</caption>
				<thead>
					<tr>
						<th scope="col">Period</th>
						<th scope="col">Value</th>
					</tr>
				</thead>
				<tbody>
					{#each data as point, index (point.label)}
						<tr>
							<th scope="row">
								{xFormat?.(point.label, index) ?? point.label}
							</th>
							<td>{valueFormat(point.value)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</figure>
