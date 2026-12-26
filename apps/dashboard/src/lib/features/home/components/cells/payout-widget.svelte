<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Withdrawable';
const RESOURCE = 'payouts';
const LOCKED_LABEL = 'Locked';
const UNPAID_LABEL = 'Unpaid';
const UNSIGNED_LABEL = 'Not signed by customers yet';
const PAID_LABEL = 'Paid out this year';
const UNLOCKS_PREFIX = 'next unlock';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { hostEarningsQueryOptions } from '#lib/api/settlement/host-earnings.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import Money from '#lib/components/ui/money.svelte';
import { shortDate } from '#lib/features/earnings/lib/earnings-copy.ts';
import { earningsViewHref } from '#lib/features/earnings/lib/earnings-links.ts';
import { EarningsView } from '#lib/features/earnings/lib/earnings-params.ts';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import WidgetState from '../widgets/widget-state.svelte';

interface PayoutWidgetProps {
	allowed: boolean;
}

let { allowed }: PayoutWidgetProps = $props();

const summary = createQuery(() => ({
	...hostEarningsQueryOptions(),
	enabled: allowed,
}));
const data = $derived(summary.data);
</script>

<Stat
	size="lg"
	label={TITLE}
	context={WidgetWindow.NOW}
	href={allowed ? earningsViewHref(EarningsView.Withdrawals) : undefined}
	hrefLabel="Open payouts"
	loading={data === undefined}
	unavailable={!(allowed && !(summary.isError && !data))}
>
	{#snippet children()}
		{#if data}
			<Money microUsd={data.availableMicroUsd} />
		{/if}
	{/snippet}
	{#snippet body()}
		<WidgetState
			query={summary}
			resource={RESOURCE}
			locked={allowed ? null : WidgetAccess.PAYOUTS}
		>
			{#if data}
				<dl class="mt-auto flex flex-col">
					<DetailItem label={LOCKED_LABEL}>
						<Money microUsd={data.lockedMicroUsd} />
						{#if data.nextUnlockAt}
							<span class="text-(--text-muted)">
								{UNLOCKS_PREFIX}
								{shortDate(data.nextUnlockAt)}
							</span>
						{/if}
					</DetailItem>
					<DetailItem label={UNPAID_LABEL}>
						<Money microUsd={data.accruedUnpostedMicroUsd} />
					</DetailItem>
					<DetailItem label={UNSIGNED_LABEL}>
						<Money microUsd={data.unsignedMicroUsd} />
					</DetailItem>
					<DetailItem label={PAID_LABEL}>
						<Money microUsd={data.withdrawnThisYearMicroUsd} />
					</DetailItem>
				</dl>
			{/if}
		</WidgetState>
	{/snippet}
</Stat>
