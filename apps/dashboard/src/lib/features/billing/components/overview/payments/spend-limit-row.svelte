<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { BillingBudget } from '@snapflow/api-client';
import { FundingDialog } from '@snapflow/schemas/billing/constants/funding-dialog.constants';
import Chip from '#lib/components/ui/chip/chip.svelte';
import type { PaymentStatus } from '#lib/features/billing/lib/funding/payment-status.ts';
import type { BillingFunding } from '#lib/features/billing/state/billing-funding.svelte.ts';
import type { BillingDialogs } from '#lib/features/billing/state/funding-dialog-request.svelte.ts';
import { formatUsd } from '#lib/utils/usd.ts';
import PaymentRow from './payment-row.svelte';

interface SpendLimitRowProps {
	funding: BillingFunding;
	dialogs: BillingDialogs;
}

const BUDGET_MODE_LABELS = {
	alert: 'Warn only',
	block_new: 'Pause rentals',
} as const satisfies Record<BillingBudget['mode'], string>;

let { funding, dialogs }: SpendLimitRowProps = $props();

const status = $derived.by((): PaymentStatus | null => {
	const overview = funding.overview.data;
	const budget = funding.budget.data;
	if (!(overview && budget)) return null;
	const limit = overview.month.limitMicroUsd;
	return limit === undefined
		? { label: 'No limit', shape: 'empty', tone: 'neutral' }
		: {
				label: `${formatUsd(limit)}/mo · ${BUDGET_MODE_LABELS[budget.mode]}`,
				shape: 'check',
				tone: 'success',
			};
});
</script>

<PaymentRow
	label="Spend limit"
	description="Warns you, or pauses what runs and blocks new starts, once the month reaches it."
	{status}
	query={funding.overview.isLoadingError ? funding.overview : funding.budget}
>
	{#if funding.canManage}
		<Chip
			size="compact"
			variant="secondary"
			onclick={() => dialogs.show(FundingDialog.SpendLimits)}
			aria-label="Change spend limit"
		>
			Change
		</Chip>
	{/if}
</PaymentRow>
