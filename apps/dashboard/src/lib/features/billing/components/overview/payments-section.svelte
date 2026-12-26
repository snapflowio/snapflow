<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import type { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import AutoSweepRow from './payments/auto-sweep-row.svelte';
import AutoTopUpRows from './payments/auto-top-up-rows.svelte';
import AutomaticPaymentsRow from './payments/automatic-payments-row.svelte';
import SpendLimitRow from './payments/spend-limit-row.svelte';

interface PaymentsSectionProps {
	funding: BillingFunding;
	dialogs: BillingDialogs;
}

let { funding, dialogs }: PaymentsSectionProps = $props();

const sweep = $derived(funding.account.data?.autoSweep ?? null);
const signReason = $derived(
	funding.signing ? null : funding.source.hintFor(funding.canManage)
);
</script>

<SectionCard
	title="Payments"
	description={funding.canManage ? (signReason ?? undefined) : undefined}
>
	{#if sweep}
		<AutoSweepRow {funding} {sweep} {signReason} />
	{/if}
	<AutoTopUpRows {funding} {dialogs} {signReason} />
	<AutomaticPaymentsRow {funding} {dialogs} {signReason} />
	<SpendLimitRow {funding} {dialogs} />
</SectionCard>
