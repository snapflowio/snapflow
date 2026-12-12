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
import { hostEscrowBalanceQueryOptions } from '#lib/api/settlement/escrow.ts';
import { hostDailyEarningsQueryOptions } from '#lib/api/settlement/host-earnings.ts';
import BarChart from '#lib/components/charts/bar-chart.svelte';
import type { BarChartPoint } from '#lib/components/charts/bar-chart-option.ts';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	formatSpendDay,
	formatSpendValue,
} from '#lib/features/billing/lib/daily-spend.ts';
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
import PeriodChangeBadge from '../widgets/period-change-badge.svelte';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface EarningsWidgetProps {
	allowed: boolean;
}

let { allowed }: EarningsWidgetProps = $props();

const daily = createQuery(() => ({
	...hostDailyEarningsQueryOptions(EARNINGS_DAYS),
	enabled: allowed,
}));
const balance = createQuery(() => ({
	...hostEscrowBalanceQueryOptions(),
	enabled: allowed,
}));
const data = $derived(daily.data);
const points = $derived(data ? dailyEarningsPoints(data) : []);
const today = $derived(points.length > 0 ? points.length - 1 : null);
const change = $derived(data ? earningsChange(data) : null);
const caption = $derived.by(() => {
	if (data && !hasEarnings(data)) return NO_EARNINGS_CAPTION;
	return balance.data ? nextPayoutCaption(balance.data) : null;
});
let hovered = $state<BarChartPoint | null>(null);
</script>

{#snippet trailing()}
	{#if change && !hovered}
		<PeriodChangeBadge {change} comparison={COMPARISON} good="up" />
	{/if}
{/snippet}

{#snippet headline()}
	<WidgetHeadline
		ready={data !== undefined}
		available={allowed && !(daily.isError && !data)}
		caption={hovered ? formatSpendDay(hovered.label) : null}
		{trailing}
	>
		{#if hovered}
			{formatSpendValue(hovered.value)}
		{:else if data}
			<Money microUsd={data.totalMicroUsd} />
		{/if}
	</WidgetHeadline>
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

<WidgetCell
	title={TITLE}
	context={WidgetWindow.LAST_30_DAYS}
	href={allowed ? resolvePath(Path.EARNINGS) : undefined}
	hrefLabel="Open earnings"
	{headline}
>
	<WidgetState
		query={daily}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.PAYOUTS}
		{loading}
	>
		<div class="mt-auto flex flex-col gap-3">
			{#if caption}
				<p class="truncate text-(--text-muted) text-sm">{caption}</p>
			{/if}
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
		</div>
	</WidgetState>
</WidgetCell>
