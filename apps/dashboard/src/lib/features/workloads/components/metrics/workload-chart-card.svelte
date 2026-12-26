<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import LineChart from '#lib/components/charts/line-chart.svelte';
import type { LineChartSeries } from '#lib/components/charts/line-chart-option.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { cn } from '#lib/utils/utils.ts';

interface WorkloadChartCardProps {
	title: string;
	series: readonly LineChartSeries[];
	maximum?: number;
	smallestScale?: number;
	byteScale?: boolean;
	valueFormat: (value: number) => string;
}

let {
	title,
	series,
	maximum,
	smallestScale,
	byteScale,
	valueFormat,
}: WorkloadChartCardProps = $props();

const measured = $derived(series.filter(({ points }) => points.length > 0));
</script>

{#snippet summary()}
	<ul class="sr-only">
		{#each measured as { name, points } (name)}
			{const values = $derived(points.map(({ value }) => value))}
			<li>
				{name}: latest {valueFormat(values.at(-1) ?? 0)}, lowest
				{valueFormat(values.reduce((low, value) => Math.min(low, value)))},
				highest
				{valueFormat(values.reduce((high, value) => Math.max(high, value)))}
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet legend()}
	{#each series as { name, tone } (name)}
		<span class="flex items-center gap-1.5 text-(--text-muted) text-sm">
			<span
				aria-hidden="true"
				class={cn(
					'w-4 border-t-2',
					tone === 'primary'
						? 'border-(--chart-primary)'
						: 'border-(--text-muted) border-dashed'
				)}
			></span>
			{name}
		</span>
	{/each}
{/snippet}

<SectionCard {title} actions={series.length > 1 ? legend : undefined}>
	{#if measured.length > 0}
		{@render summary()}
		<LineChart
			{series}
			{maximum}
			{smallestScale}
			{byteScale}
			{valueFormat}
			label={title}
		/>
	{:else}
		<p class="py-8 text-center text-(--text-muted) text-sm">
			No measurements in this period yet.
		</p>
	{/if}
</SectionCard>
