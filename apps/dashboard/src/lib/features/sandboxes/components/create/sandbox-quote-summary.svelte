<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->
<script lang="ts" module>
import { MachineUnavailableReason, type Quote } from '@snapflow/api-client';
import { type CreateQueryResult, createQuery } from '@tanstack/svelte-query';
import {
	BillingNoticeId,
	monthlySpendLimitLabel,
} from '#lib/features/billing/lib/overview/billing-overview.ts';

type SandboxQuoteView = Pick<
	CreateQueryResult<Quote>,
	'data' | 'isError' | 'isPending'
>;

const WHOLE_MACHINE_LABEL = 'Whole machine, when empty';
const WHOLE_MACHINE_NOTE =
	'Takes the machine’s full shape and runs only while no other sandbox does; nothing else is placed there meanwhile.';
const DEFAULT_NEXT_STEP = 'Change the placement or try again later.';
const NEXT_STEPS: Readonly<Partial<Record<MachineUnavailableReason, string>>> =
	{
		[MachineUnavailableReason.MissingFeature]:
			'Remove the capability or choose another machine.',
		[MachineUnavailableReason.VolumeNotAccepted]:
			'Choose a machine that runs virtual machines.',
	};
const START_NOTICE_IDS: ReadonlySet<string> = new Set([
	BillingNoticeId.StartRunway,
]);
</script>

<script lang="ts">
import {
	ApiErrorCode,
	type BillingRestriction,
	PlacementKind,
} from '@snapflow/api-client';
import { billingProfileQueryOptions } from '#lib/api/billing/receipts.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import {
	consumptionTaxLabel,
	grossMicroUsd,
} from '#lib/features/billing/lib/overview/billing-profile.ts';
import AttentionNotices from '#lib/features/home/components/attention-notices.svelte';
import { AttentionArea } from '#lib/features/home/lib/attention-item.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import { MACHINE_UNAVAILABLE_REASON_LABELS } from '#lib/features/listings/lib/listing-format.ts';
import SandboxAttentionNotice from '#lib/features/sandboxes/components/sandbox-attention-notice.svelte';
import {
	billingRestrictionAttention,
	type SandboxAttention,
} from '#lib/features/sandboxes/lib/sandbox-attention.ts';
import { formatCount } from '#lib/utils/format.ts';
import { formatHourlyPrice, formatMicroUsd } from '#lib/utils/usd.ts';

interface SandboxQuoteSummaryProps {
	quote: SandboxQuoteView;
	wholeMachine?: boolean;
	onWholeMachineChange?: (wholeMachine: boolean) => void;
}

let {
	quote,
	wholeMachine = false,
	onWholeMachineChange,
}: SandboxQuoteSummaryProps = $props();

const profile = createQuery(() => billingProfileQueryOptions());
const consumptionTax = $derived(profile.data?.consumptionTax ?? null);

const attention = getAttention();
const spendLimit = $derived(monthlySpendLimitLabel(attention.billingOverview));
const startNotices = $derived(
	attention
		.issuesIn(AttentionArea.Billing)
		.filter((item) => START_NOTICE_IDS.has(item.id))
);

function restrictionAttention(
	restriction: BillingRestriction
): SandboxAttention {
	const base = billingRestrictionAttention(restriction);
	return restriction === ApiErrorCode.MonthlyBudgetExhausted && spendLimit
		? { ...base, info: `${base.info} ${spendLimit}.` }
		: base;
}
</script>

{#if quote.isError}
	<Notice tone="warning">
		{#snippet title()}
			A price quote is not available right now
		{/snippet}
		{#snippet info()}
			Review the source, resources and placement before creating.
		{/snippet}
	</Notice>
{:else if quote.isPending || !quote.data}
	<Notice>
		{#snippet title()}
			Checking current prices...
		{/snippet}
	</Notice>
{:else if quote.data.billingRestriction}
	<SandboxAttentionNotice
		attention={restrictionAttention(quote.data.billingRestriction)}
	/>
{:else if !quote.data.available}
	{const unavailableReason = $derived(quote.data.unavailableReason)}
	<Notice tone="warning">
		{#snippet title()}
			No machine can take this sandbox right now
		{/snippet}
		{#snippet info()}
			{unavailableReason
				? `${MACHINE_UNAVAILABLE_REASON_LABELS[unavailableReason]}. ${NEXT_STEPS[unavailableReason] ?? DEFAULT_NEXT_STEP}`
				: 'Widen the placement constraints or try again later.'}
		{/snippet}
	</Notice>
{:else}
	{const data = $derived(quote.data)}
	<div class="flex flex-col gap-y-3">
		<AttentionNotices items={startNotices} />
		<ModalReviewSection title="Price">
			<KeyValueRow
				align="end"
				label="Running"
				value={formatHourlyPrice(data.hourlyPriceMicroUsd)}
			/>
			{#if consumptionTax}
				<KeyValueRow
					align="end"
					label={`Running with ${consumptionTaxLabel(consumptionTax)}`}
					value={formatHourlyPrice(
						grossMicroUsd(data.hourlyPriceMicroUsd, consumptionTax)
					)}
				/>
			{/if}
			<KeyValueRow
				align="end"
				label="Stopped on the host"
				value={formatHourlyPrice(data.stoppedHourlyPriceMicroUsd)}
			/>
			{#if data.wholeMachineHourlyPriceMicroUsd && onWholeMachineChange}
				{const wholeMachinePrice = $derived(
					formatHourlyPrice(data.wholeMachineHourlyPriceMicroUsd)
				)}
				{#snippet wholeMachineChoice()}
					<span class="inline-flex items-center gap-2">
						{wholeMachinePrice}
						<Switch
							aria-label={WHOLE_MACHINE_LABEL}
							bind:checked={() => wholeMachine, onWholeMachineChange}
						/>
					</span>
				{/snippet}
				<KeyValueRow
					align="end"
					label={WHOLE_MACHINE_LABEL}
					value={wholeMachineChoice}
				/>
			{/if}
			<KeyValueRow
				align="end"
				label="Daily · monthly"
				value={`${formatMicroUsd(data.dailyPriceMicroUsd)} · ${formatMicroUsd(data.monthlyPriceMicroUsd)}`}
			/>
			<KeyValueRow
				align="end"
				label="Balance needed to start"
				value={formatMicroUsd(data.minimumFundingMicroUsd)}
			/>
			<KeyValueRow
				align="end"
				label="Price increases apply"
				value={`At the next start or after ${data.priceLockDays} days`}
			/>
			{#if data.placementKind === PlacementKind.Flexible}
				<KeyValueRow
					align="end"
					label="Eligible machines"
					value={formatCount(data.eligibleMachineCount)}
				/>
			{/if}
		</ModalReviewSection>
		<p class="text-(--text-subtle) text-xs">
			The balance needed covers an hour of everything your organization would
			then run, the reserve for the disks it keeps, and any storage still owed.
		</p>
		{#if data.wholeMachine}
			<p class="text-(--text-muted) text-sm">{WHOLE_MACHINE_NOTE}</p>
		{/if}
	</div>
{/if}
