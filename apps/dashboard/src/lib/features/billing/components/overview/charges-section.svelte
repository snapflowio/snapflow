<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { ChargeKind, type PaymentChannelCharge } from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import Cpu from '~icons/keyline-icons/cpu-two-tone';
import Database from '~icons/keyline-icons/database-two-tone';
import HardDrive from '~icons/keyline-icons/hard-drive-two-tone';
import Layers from '~icons/keyline-icons/layers-two-tone';

const CHARGES_TITLE = 'Charges';
const CHARGES_INFO =
	'What your usage costs at Snapflow prices. Pending charges are taken from your balance.';
const OPEN_CHARGES_LABEL = 'Not settled yet';
const CHARGES_SKELETON_ROWS = 3;
const NAMED_SANDBOX_LIMIT = 100;

const CHARGE_ICONS: Readonly<Record<ChargeKind, IconComponent>> = {
	[ChargeKind.Compute]: Cpu,
	[ChargeKind.Volume]: Database,
	[ChargeKind.Storage]: HardDrive,
	[ChargeKind.PlatformService]: Layers,
};
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { topSandboxUsageQueryOptions } from '#lib/api/billing/usage.ts';
import { paymentChannelQueryOptions } from '#lib/api/settlement/channels.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Money from '#lib/components/ui/money.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	CHARGE_KIND_LABELS,
	chargeKey,
	chargesStatus,
	pendingChargesMicroUsd,
	shortResourceId,
} from '#lib/features/billing/lib/overview/charges.ts';
import { sandboxUsageHref } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import { formatMoment } from '#lib/utils/format.ts';

const channel = createQuery(() => paymentChannelQueryOptions());
const earliest = $derived(
	channel.data?.charges
		.filter((charge) => charge.sandboxId)
		.map((charge) => charge.startedAt)
		.toSorted()
		.at(0)
);
const usage = createQuery(() => ({
	...topSandboxUsageQueryOptions({
		from: earliest ?? '',
		limit: NAMED_SANDBOX_LIMIT,
	}),
	enabled: earliest !== undefined,
}));
const sandboxNames = $derived(
	new Map(
		usage.data?.items.map(({ sandboxId, sandboxName }) => [
			sandboxId,
			sandboxName,
		])
	)
);

function chargeName(charge: PaymentChannelCharge): string | null {
	if (charge.volumeId) return shortResourceId(charge.volumeId);
	if (!charge.sandboxId) return null;
	return (
		sandboxNames.get(charge.sandboxId) ?? shortResourceId(charge.sandboxId)
	);
}
</script>

{#snippet status()}
	{#if channel.data}
		{const current = $derived(chargesStatus(channel.data))}
		<span class="text-(--text-muted) text-sm max-sm:hidden">
			{`Covered until ${formatMoment(channel.data.coveredAt)}`}
		</span>
		<Badge size="sm" variant={current.variant}>{current.label}</Badge>
	{/if}
{/snippet}

{#snippet chargeRow(charge: PaymentChannelCharge)}
	{const Icon = $derived(CHARGE_ICONS[charge.kind])}
	{const kind = $derived(CHARGE_KIND_LABELS[charge.kind])}
	{const name = $derived(chargeName(charge))}
	<div data-settings-row="" class="flex min-w-0 items-center gap-3 text-sm">
		<Icon class="size-4 shrink-0 text-(--text-icon)" />
		{#if charge.sandboxId && name}
			<a
				href={sandboxUsageHref(charge.sandboxId)}
				class="truncate rounded-xs text-(--text-primary) underline-offset-4 outline-none focus-visible:focus-ring hover-hover:underline"
			>
				{name}
			</a>
		{:else}
			<span class="truncate text-(--text-primary)">{name ?? kind}</span>
		{/if}
		{#if name}
			<span class="shrink-0 text-(--text-muted)">{kind}</span>
		{/if}
		<Money
			class="ml-auto shrink-0 text-(--text-primary)"
			microUsd={charge.priceMicroUsd}
			precise
		/>
	</div>
{/snippet}

<SectionCard title={CHARGES_TITLE} info={CHARGES_INFO} actions={status}>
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
				<div data-settings-row="totals" class="grid gap-6 sm:grid-cols-3">
					<Stat label="Pending">
						<Money microUsd={pendingChargesMicroUsd(data)} />
					</Stat>
					<Stat label="Paid">
						<Money microUsd={data.claimedMicroUsd} />
					</Stat>
					<Stat label="Total charged">
						<Money microUsd={data.chargedMicroUsd} />
					</Stat>
				</div>
				{#if data.charges.length > 0}
					<p data-settings-row="" class="text-(--text-muted) text-xs">
						{OPEN_CHARGES_LABEL}
					</p>
				{/if}
				{#each data.charges as charge (chargeKey(charge))}
					{@render chargeRow(charge)}
				{/each}
			{:else}
				<p class="text-(--text-muted) text-sm">
					No charges yet. They show up here once something runs.
				</p>
			{/if}
		{/snippet}
	</QueryView>
</SectionCard>
