<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Monthly spend';
const RESOURCE = 'monthly spend';
const COMPARISON = 'compared with last month';
const EMPTY_TITLE = 'No spend yet';
const EMPTY_DESCRIPTION = 'Each month of usage shows up here.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { monthlySpendQueryOptions } from '#lib/api/billing/billing.ts';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import {
	MONTHLY_SPEND_MONTHS,
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import {
	currentMonthSpend,
	hasMonthlySpend,
	monthlyBars,
	monthOverMonthChange,
} from '#lib/features/home/lib/monthly-spend.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { cn } from '#lib/utils/utils.ts';
import PeriodChangeBadge from '../widgets/period-change-badge.svelte';
import ShareBar from '../widgets/share-bar.svelte';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface MonthlySpendWidgetProps {
	allowed: boolean;
}

let { allowed }: MonthlySpendWidgetProps = $props();

const spend = createQuery(() => ({
	...monthlySpendQueryOptions(MONTHLY_SPEND_MONTHS),
	enabled: allowed,
}));
const data = $derived(spend.data);
const bars = $derived(data ? monthlyBars(data) : []);
const current = $derived(data ? currentMonthSpend(data) : null);
const change = $derived(data ? monthOverMonthChange(data) : null);
</script>

{#snippet trailing()}
	{#if change}
		<PeriodChangeBadge {change} comparison={COMPARISON} />
	{/if}
{/snippet}

{#snippet headline()}
	<WidgetHeadline
		ready={data !== undefined}
		available={allowed && !(spend.isError && !data)}
		{trailing}
	>
		{#if current !== null}
			<Money microUsd={current} />
		{/if}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.LAST_6_MONTHS}
	href={allowed ? resolvePath(Path.BILLING_HISTORY) : undefined}
	hrefLabel="Open billing history"
	{headline}
>
	<WidgetState
		query={spend}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.BILLING}
		empty={data ? !hasMonthlySpend(data) : false}
		emptyTitle={EMPTY_TITLE}
		emptyDescription={EMPTY_DESCRIPTION}
	>
		<ul class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center text-sm">
			{#each bars as bar (bar.key)}
				<li
					class="col-span-3 grid grid-cols-subgrid items-center border-border border-t py-2"
				>
					<span
						class={cn(
							'tabular-nums',
							bar.highlighted ? 'text-(--text-primary)' : 'text-(--text-muted)'
						)}
					>
						{bar.label}
					</span>
					<span class="px-4">
						<ShareBar
							percent={bar.sharePercent}
							highlighted={bar.highlighted}
						/>
					</span>
					<span
						class={cn(
							'text-right tabular-nums',
							bar.highlighted ? 'text-(--text-primary)' : 'text-(--text-muted)'
						)}
					>
						<Money microUsd={bar.totalMicroUsd} />
					</span>
				</li>
			{/each}
		</ul>
	</WidgetState>
</WidgetCell>
