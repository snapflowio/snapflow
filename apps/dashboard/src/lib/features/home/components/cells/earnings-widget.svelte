<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Earnings';
const RESOURCE = 'earnings';
const CHART_LABEL = 'Daily earnings over the last 30 days';
const COMPARISON = 'compared with the 30 days before';
const NO_EARNINGS_CAPTION = 'No earnings in the last 30 days';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import {
	hostDailyEarningsQueryOptions,
	hostEarningsQueryOptions,
} from '#lib/api/settlement/host-earnings.ts';
import BarChart from '#lib/components/charts/bar-chart.svelte';
import type { BarChartPoint } from '#lib/components/charts/bar-chart-option.ts';
import Stat from '#lib/components/stat/stat.svelte';
import StatDelta from '#lib/components/stat/stat-delta.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	formatSpendDay,
	formatSpendValue,
} from '#lib/features/billing/lib/usage/daily-spend.ts';
import {
	dailyEarningsPoints,
	earningsChange,
	hasEarnings,
	nextPayoutCaption,
} from '#lib/features/home/lib/daily-earnings.ts';
import {
	EARNINGS_DAYS,
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import WidgetState from '../widgets/widget-state.svelte';

interface EarningsWidgetProps {
	allowed: boolean;
}

let { allowed }: EarningsWidgetProps = $props();

const daily = createQuery(() => ({
	...hostDailyEarningsQueryOptions(EARNINGS_DAYS),
	enabled: allowed,
}));
const summary = createQuery(() => ({
	...hostEarningsQueryOptions(),
	enabled: allowed,
}));
const data = $derived(daily.data);
const points = $derived(data ? dailyEarningsPoints(data) : []);
const today = $derived(points.length > 0 ? points.length - 1 : null);
const change = $derived(data ? earningsChange(data) : null);
const caption = $derived.by(() => {
	if (data && !hasEarnings(data)) return NO_EARNINGS_CAPTION;
	return summary.data ? nextPayoutCaption(summary.data) : null;
});
let hovered = $state<BarChartPoint | null>(null);
</script>

{#snippet trailing()}
	{#if change && !hovered}
		<StatDelta {change} comparison={COMPARISON} good="up" />
	{/if}
{/snippet}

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
	context={WidgetWindow.LAST_30_DAYS}
	href={allowed ? resolvePath(Path.EARNINGS) : undefined}
	hrefLabel="Open earnings"
	loading={data === undefined}
	unavailable={!(allowed && !(daily.isError && !data))}
	unit={hovered ? formatSpendDay(hovered.label) : null}
	{trailing}
>
	{#snippet children()}
		{#if hovered}
			{formatSpendValue(hovered.value)}
		{:else if data}
			<Money microUsd={data.totalMicroUsd} />
		{/if}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={daily}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.PAYOUTS}
			{loading}
		>
			<div class="mt-auto flex flex-col gap-3">
				{#if caption}
					<p class="text-pretty text-(--text-muted) text-sm">{caption}</p>
				{/if}
				{#if data && hasEarnings(data)}
					<BarChart
						variant="compact"
						data={points}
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
		</WidgetState>
	{/snippet}
</Stat>
