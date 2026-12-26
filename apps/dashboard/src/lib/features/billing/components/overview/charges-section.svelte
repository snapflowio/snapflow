<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CHARGES_TITLE = 'Charges';
const CHARGES_INFO =
	'What your usage costs at Snapflow prices. Pending charges settle from your balance through automatic payments.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { paymentChannelQueryOptions } from '#lib/api/settlement/channels.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	chargeKey,
	chargeLabel,
	chargesStatus,
	pendingChargesMicroUsd,
} from '#lib/features/billing/lib/overview/charges.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

const CHARGES_SKELETON_ROWS = 3;

const channel = createQuery(() => paymentChannelQueryOptions());
</script>

<SectionCard title={CHARGES_TITLE} info={CHARGES_INFO}>
	<QueryView
		query={channel}
		errorMessage="Couldn't load your charges"
		variant="inline"
	>
		{#snippet pending()}
			<Skeleton class="h-9" repeat={CHARGES_SKELETON_ROWS} fade />
		{/snippet}
		{#snippet children(data)}
			{#if data}
				<KeyValueList framed={false}>
					<KeyValueRow
						label="Pending charges"
						value={formatUsd(pendingChargesMicroUsd(data))}
					/>
					<KeyValueRow
						label="Charged"
						value={formatUsd(data.chargedMicroUsd)}
					/>
					<KeyValueRow label="Paid" value={formatUsd(data.claimedMicroUsd)} />
					<KeyValueRow label="Payments" value={chargesStatus(data)} />
					<KeyValueRow
						label="Covered until"
						value={formatDateTime(data.coveredAt)}
					/>
					{#each data.charges as charge (chargeKey(charge))}
						<KeyValueRow
							label={chargeLabel(charge)}
							value={formatUsd(charge.priceMicroUsd)}
						/>
					{/each}
				</KeyValueList>
			{:else}
				<p class="text-(--text-muted) text-sm">
					No charges yet. They show up here once something runs.
				</p>
			{/if}
		{/snippet}
	</QueryView>
</SectionCard>
