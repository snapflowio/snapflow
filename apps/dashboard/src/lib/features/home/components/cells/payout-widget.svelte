<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Not paid out';
const RESOURCE = 'payouts';
const AVAILABLE_LABEL = 'Ready to pay out';
const LOCKED_LABEL = 'In withdrawal delay';
const PAID_LABEL = 'Paid out so far';
const UNLOCKS_PREFIX = 'until';
const UNKNOWN_WHILE_OFFLINE = 'Chain unreachable';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { hostEscrowBalanceQueryOptions } from '#lib/api/settlement/escrow.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import { shortDate } from '#lib/features/earnings/lib/earnings-copy.ts';
import { earningsViewHref } from '#lib/features/earnings/lib/earnings-links.ts';
import { EarningsView } from '#lib/features/earnings/lib/earnings-params.ts';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface PayoutWidgetProps {
	allowed: boolean;
}

let { allowed }: PayoutWidgetProps = $props();

const balance = createQuery(() => ({
	...hostEscrowBalanceQueryOptions(),
	enabled: allowed,
}));
const data = $derived(balance.data);
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={data !== undefined}
		available={allowed && !(balance.isError && !data)}
	>
		{#if data}
			<Money microUsd={data.pendingMicroUsd} />
		{/if}
	</WidgetHeadline>
{/snippet}

{#snippet chainAmount(microUsd: string | null)}
	{#if microUsd === null}
		<span class="text-(--text-subtle)">{UNKNOWN_WHILE_OFFLINE}</span>
	{:else}
		<Money {microUsd} />
	{/if}
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.NOW}
	href={allowed ? earningsViewHref(EarningsView.Payouts) : undefined}
	hrefLabel="Open payouts"
	{headline}
>
	<WidgetState
		query={balance}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.PAYOUTS}
	>
		{#if data}
			<dl class="mt-auto flex flex-col">
				<DetailItem label={AVAILABLE_LABEL}>
					{@render chainAmount(data.availableMicroUsd)}
				</DetailItem>
				<DetailItem label={LOCKED_LABEL}>
					{@render chainAmount(data.lockedMicroUsd)}
					{#if data.nextUnlockAt}
						<span class="text-(--text-muted)">
							{UNLOCKS_PREFIX}
							{shortDate(data.nextUnlockAt)}
						</span>
					{/if}
				</DetailItem>
				<DetailItem label={PAID_LABEL}>
					<Money microUsd={data.withdrawnMicroUsd} />
				</DetailItem>
			</dl>
		{/if}
	</WidgetState>
</WidgetCell>
