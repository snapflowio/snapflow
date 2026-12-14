<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const TITLE = 'Balance';
const RESOURCE = 'the balance';
const NOTHING_RUNNING = 'Nothing running';
const RUNWAY_LABEL = 'Runway';
const BURN_LABEL = 'Spending';
const AVAILABLE_CAPTION = 'available';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { escrowAccountQueryOptions } from '#lib/api/settlement/escrow.ts';
import DetailItem from '#lib/components/detail/detail-item.svelte';
import WidgetCell from '#lib/components/detail/widget-cell.svelte';
import Money from '#lib/components/ui/money.svelte';
import { formatRunway } from '#lib/features/billing/lib/billing-overview.ts';
import {
	WidgetAccess,
	WidgetWindow,
} from '#lib/features/home/lib/home-widgets.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import WidgetHeadline from '../widgets/widget-headline.svelte';
import WidgetState from '../widgets/widget-state.svelte';

interface BalanceWidgetProps {
	allowed: boolean;
}

let { allowed }: BalanceWidgetProps = $props();

const account = createQuery(() => ({
	...escrowAccountQueryOptions(),
	enabled: allowed,
}));
const data = $derived(account.data);
const burning = $derived(data ? BigInt(data.burnMicroUsdPerHour) > 0n : false);
const runway = $derived(
	data && burning ? formatRunway(data.runwaySeconds) : null
);
</script>

{#snippet headline()}
	<WidgetHeadline
		ready={data !== undefined}
		available={allowed && !(account.isError && !data)}
		caption={AVAILABLE_CAPTION}
	>
		{#if data}
			<Money microUsd={data.availableMicroUsd} />
		{/if}
	</WidgetHeadline>
{/snippet}

<WidgetCell
	title={TITLE}
	context={WidgetWindow.NOW}
	href={allowed ? resolvePath(Path.BILLING) : undefined}
	hrefLabel="Open billing"
	{headline}
>
	<WidgetState
		query={account}
		resource={RESOURCE}
		locked={allowed ? null : WidgetAccess.BILLING}
	>
		{#if data}
			<dl class="mt-auto flex flex-col">
				<DetailItem
					label={RUNWAY_LABEL}
					value={runway ? `≈ ${runway}` : NOTHING_RUNNING}
				/>
				<DetailItem label={BURN_LABEL}>
					<Money microUsd={data.burnMicroUsdPerHour} unit="/h" />
				</DetailItem>
			</dl>
		{/if}
	</WidgetState>
</WidgetCell>
