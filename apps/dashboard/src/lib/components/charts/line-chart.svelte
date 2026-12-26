<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { CHART_HEIGHT_PX } from './chart-layout.ts';

const PRIMARY_TOKEN = 'var(--chart-primary)';
const SECONDARY_TOKEN = 'var(--text-muted)';
const AXIS_TOKEN = 'var(--text-subtle)';
const GRID_TOKEN = 'var(--chart-axis)';
const SURFACE_TOKEN = 'var(--surface-3)';
const TEXT_TOKEN = 'var(--text-primary)';
</script>

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import { prefersReducedMotion } from 'svelte/motion';
import { formatDateTime } from '#lib/utils/format.ts';
import { readCssColor } from './chart-config.ts';
import ChartGhostGrid from './chart-ghost-grid.svelte';
import EChart from './echart.svelte';
import {
	buildLineChartOption,
	type LineChartPalette,
	type LineChartSeries,
} from './line-chart-option.ts';

interface LineChartProps {
	series: readonly LineChartSeries[];
	label: string;
	loading?: boolean;
	maximum?: number;
	smallestScale?: number;
	byteScale?: boolean;
	valueFormat?: (value: number) => string;
	class?: ClassValue;
}

let {
	series,
	label,
	loading = false,
	maximum,
	smallestScale,
	byteScale,
	valueFormat = String,
	class: className,
}: LineChartProps = $props();

let palette = $state.raw<LineChartPalette>();

const summaries = $derived(
	series.flatMap(({ name, points }) => {
		const latest = points.at(-1);
		if (!latest) return [];
		const values = points.map(({ value }) => value);
		return [
			{
				name,
				latest: latest.value,
				lowest: values.reduce((low, value) => Math.min(low, value)),
				highest: values.reduce((high, value) => Math.max(high, value)),
			},
		];
	})
);

const option = $derived(
	palette &&
		buildLineChartOption({
			series,
			palette,
			animate: !prefersReducedMotion.current,
			maximum,
			smallestScale,
			byteScale,
			valueFormat,
		})
);

const pointCount = $derived(series[0]?.points.length ?? 0);

function pointText(index: number): string {
	const time = series[0]?.points[index]?.time;
	if (time === undefined) return '';
	const values = series.flatMap(({ name, points }) => {
		const point = points[index];
		return point ? [`${name} ${valueFormat(point.value)}`] : [];
	});
	return [formatDateTime(new Date(time)), ...values].join(', ');
}

function resolvePalette(node: HTMLElement): void {
	palette = {
		primary: readCssColor(node, PRIMARY_TOKEN),
		secondary: readCssColor(node, SECONDARY_TOKEN),
		axis: readCssColor(node, AXIS_TOKEN),
		grid: readCssColor(node, GRID_TOKEN),
		surface: readCssColor(node, SURFACE_TOKEN),
		text: readCssColor(node, TEXT_TOKEN),
	};
}
</script>

<figure
	{@attach resolvePalette}
	aria-label={label}
	class={['relative m-0 w-full', className]}
	style:height={`${CHART_HEIGHT_PX}px`}
>
	{#if loading}
		<ChartGhostGrid />
	{:else if option}
		<EChart
			{option}
			cursor={{ label, count: pointCount, valueText: pointText }}
			class="h-full w-full"
		/>
		<div class="sr-only">
			<table>
				<caption>
					{label}
				</caption>
				<thead>
					<tr>
						<th scope="col">Series</th>
						<th scope="col">Latest</th>
						<th scope="col">Lowest</th>
						<th scope="col">Highest</th>
					</tr>
				</thead>
				<tbody>
					{#each summaries as summary (summary.name)}
						<tr>
							<th scope="row">{summary.name}</th>
							<td>{valueFormat(summary.latest)}</td>
							<td>{valueFormat(summary.lowest)}</td>
							<td>{valueFormat(summary.highest)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</figure>
