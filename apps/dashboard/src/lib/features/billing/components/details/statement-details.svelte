<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { BillingStatementCustomer } from '@snapflow/api-client';

function nonZero(microUsd: string): boolean {
	return BigInt(microUsd) !== 0n;
}

function statementTotal(customer: BillingStatementCustomer): string {
	return (
		BigInt(customer.usageMicroUsd) +
		BigInt(customer.storageMicroUsd) +
		BigInt(customer.taxMicroUsd) -
		BigInt(customer.refundsMicroUsd)
	).toString();
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { billingStatementQueryOptions } from '#lib/api/billing/usage.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import {
	billingResourceDetail,
	billingResourceName,
} from '#lib/features/billing/lib/usage/billing-resource.ts';
import { formatStatementPeriod } from '#lib/features/billing/lib/usage/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

interface StatementDetailsProps {
	month: string;
}

let { month }: StatementDetailsProps = $props();

const statement = createQuery(() => billingStatementQueryOptions(month));
</script>

{#snippet row(rowLabel: string, rowValue: string, rowDetail?: string)}
	<KeyValueRow info={rowDetail}>
		{#snippet label()}
			{rowLabel}
		{/snippet}
		{#snippet value()}
			{rowValue}
		{/snippet}
	</KeyValueRow>
{/snippet}

{#snippet heading(text: string)}
	<h3 class="card-title mt-1.5">{text}</h3>
{/snippet}

<QueryView
	query={statement}
	loadingMessage="Loading the statement"
	errorMessage="The statement could not be loaded."
>
	{#snippet children(data)}
		{const { customer } = $derived(data)}
		<div class="flex flex-col gap-2.5 pt-1">
			<KeyValueList>
				{@render row(
					'Period (UTC)',
					formatStatementPeriod(data.periodStart, data.periodEnd)
				)}
				{@render row('Status', data.open ? 'In progress' : 'Closed')}
			</KeyValueList>
			{@render heading('Charges')}
			<KeyValueList>
				{@render row(
					'Usage',
					formatUsd(customer.usageMicroUsd),
					`Compute ${formatUsd(customer.computeMicroUsd)}, disks ${formatUsd(customer.disksMicroUsd)}`
				)}
				{@render row(
					'Storage',
					formatUsd(customer.storageMicroUsd),
					'Archives, snapshots and volume backups'
				)}
				{#if nonZero(customer.taxMicroUsd)}
					{@render row(
						'VAT',
						formatUsd(customer.taxMicroUsd),
						'On the usage and storage above'
					)}
				{/if}
				{#if nonZero(customer.refundsMicroUsd)}
					{@render row(
						'Refunds',
						formatUsd(customer.refundsMicroUsd),
						'Taken off the total, VAT included'
					)}
				{/if}
				{@render row('Total', formatUsd(statementTotal(customer)))}
			</KeyValueList>
			{@render heading('Balance')}
			<KeyValueList>
				{@render row(
					'Opening balance',
					formatUsd(customer.openingEscrowMicroUsd)
				)}
				{#if nonZero(customer.depositsMicroUsd)}
					{@render row('Deposits', formatUsd(customer.depositsMicroUsd))}
				{/if}
				{#if nonZero(customer.withdrawalsMicroUsd)}
					{@render row('Withdrawals', formatUsd(customer.withdrawalsMicroUsd))}
				{/if}
				{@render row(
					'Paid to Snapflow',
					formatUsd(customer.paidMicroUsd),
					'Settles the charges above'
				)}
				{@render row(
					'Closing balance',
					formatUsd(customer.closingEscrowMicroUsd)
				)}
				{#if nonZero(customer.closingOwedMicroUsd)}
					{@render row(
						'Still owed',
						formatUsd(customer.closingOwedMicroUsd),
						'Charges with their VAT not yet paid from your balance'
					)}
				{/if}
			</KeyValueList>
			{#if customer.usageByResource.length > 0}
				{@render heading('Usage by resource')}
				<KeyValueList>
					{#each customer.usageByResource as usage, index (`${usage.kind}-${usage.id}-${index}`)}
						{@render row(
							billingResourceName(usage),
							formatUsd(usage.amountMicroUsd),
							billingResourceDetail(usage)
						)}
					{/each}
				</KeyValueList>
			{/if}
			{#if data.open}
				<p class="px-0.5 text-(--text-tertiary) text-xs">
					Amounts change until the month ends.
				</p>
			{/if}
		</div>
	{/snippet}
</QueryView>
