<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Spend';
const RESOURCE = 'spend';
const CHART_LABEL = 'Daily spend this month';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { billingOverviewQueryOptions } from '#lib/api/billing/billing.ts';
import BarChart from '#lib/components/charts/bar-chart.svelte';
import type { BarChartPoint } from '#lib/components/charts/bar-chart-option.ts';
import Stat from '#lib/components/stat/stat.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	dailySpendPoints,
	formatSpendDay,
	formatSpendValue,
	hasDailySpend,
	spendDayIndex,
} from '#lib/features/billing/lib/usage/daily-spend.ts';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { spendThisMonthCaption } from '#lib/features/home/lib/spend-this-month.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import WidgetState from '../widgets/widget-state.svelte';

interface SpendThisMonthWidgetProps {
	allowed: boolean;
}

let { allowed }: SpendThisMonthWidgetProps = $props();

const overview = createQuery(() => ({
	...billingOverviewQueryOptions(),
	enabled: allowed,
}));
const data = $derived(overview.data);
const observedAt = $derived(data ? new Date(data.observedAt) : null);
const points = $derived(
	data && observedAt ? dailySpendPoints(data.daily, observedAt) : []
);
const chartData = $derived<BarChartPoint[]>(
	points.map((point) => ({ label: point.date, value: point.total }))
);
const today = $derived(observedAt ? spendDayIndex(points, observedAt) : null);
let hovered = $state<BarChartPoint | null>(null);
</script>

{#snippet loading()}
	<BarChart
		variant="compact"
		data={[]}
		loading
		label={CHART_LABEL}
		class="mt-auto"
	/>
{/snippet}

<Stat
	size="lg"
	label={TITLE}
	context={WidgetWindow.THIS_MONTH}
	href={allowed ? resolvePath(Path.BILLING_USAGE) : undefined}
	hrefLabel="Open usage"
	loading={data === undefined}
	unavailable={!(allowed && !(overview.isError && !data))}
	unit={hovered ? formatSpendDay(hovered.label) : null}
>
	{#snippet children()}
		{#if hovered}
			{formatSpendValue(hovered.value)}
		{:else if data}
			<Money microUsd={data.month.actualMicroUsd} />
		{/if}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={overview}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.BILLING}
			{loading}
		>
			{#if data}
				<div class="mt-auto flex flex-col gap-3">
					<p class="text-pretty text-(--text-muted) text-sm">
						{spendThisMonthCaption(data.month, hasDailySpend(points))}
					</p>
					{#if hasDailySpend(points)}
						<BarChart
							variant="compact"
							data={chartData}
							label={CHART_LABEL}
							highlightIndex={today}
							xFormat={(label) => formatSpendDay(label)}
							valueFormat={formatSpendValue}
							onHover={(point) => {
								hovered = point;
							}}
						/>
					{/if}
				</div>
			{/if}
		</WidgetState>
	{/snippet}
</Stat>
