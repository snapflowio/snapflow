<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { titleCase } from '#lib/utils/text.ts';
import { formatUsd } from '#lib/utils/usd.ts';

function formatSignedMicroUsd(value: string): string {
	return `${BigInt(value) > 0n ? '+' : ''}${formatUsd(value)}`;
}
</script>

<script lang="ts">
import type { BillingLineItem } from '@snapflow/api-client';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import {
	billingEvidencePresentation,
	formatReconciliationReason,
} from '#lib/features/billing/lib/usage/billing-evidence.ts';
import {
	formatConsumedQuantities,
	formatPricedQuantities,
} from '#lib/features/billing/lib/usage/billing-quantities.ts';
import {
	billingResourceDetail,
	billingResourceName,
} from '#lib/features/billing/lib/usage/billing-resource.ts';
import { formatServiceWindow } from '#lib/features/billing/lib/usage/billing-usage.ts';
import { formatOptionalDateTime } from '#lib/utils/format.ts';

interface ChargeDetailsProps {
	line: BillingLineItem;
}

let { line }: ChargeDetailsProps = $props();

const evidence = $derived(billingEvidencePresentation(line.evidenceStatus));
</script>

{#snippet row(
	rowLabel: string,
	rowValue: string,
	rowDetail?: string,
	valueClass?: string
)}
	<KeyValueRow info={rowDetail}>
		{#snippet label()}
			{rowLabel}
		{/snippet}
		{#snippet value()}
			<span class={['block', valueClass]}>{rowValue}</span>
		{/snippet}
	</KeyValueRow>
{/snippet}

<div class="flex flex-col gap-2.5 pt-1">
	<KeyValueList>
		<KeyValueRow label="Charge" value={titleCase(line.resourceSku)} />
		<KeyValueRow label="Amount" value={formatUsd(line.effectiveMicroUsd)} />
		<KeyValueRow mono copy={line.id} label="Charge ID" value={line.id} />
		{@render row('Evidence', evidence.label, evidence.description)}
		{#if line.reconciliationReason}
			{@render row(
				'Review findings',
				formatReconciliationReason(line.reconciliationReason)
			)}
		{/if}
		{@render row(
			'Service window',
			formatServiceWindow(line.periodStart, line.periodEnd)
		)}
		{@render row(
			'Reconciled',
			formatOptionalDateTime(line.reconciledAt, 'Not yet reconciled')
		)}
	</KeyValueList>
	<KeyValueList>
		{@render row('Original', formatUsd(line.amountMicroUsd))}
		{#if BigInt(line.adjustmentMicroUsd) !== 0n}
			{@render row('Adjustment', formatSignedMicroUsd(line.adjustmentMicroUsd))}
		{/if}
		{@render row('Total', formatUsd(line.effectiveMicroUsd))}
	</KeyValueList>
	<KeyValueList>
		{@render row(
			'Charged for',
			billingResourceName(line.resource),
			billingResourceDetail(line.resource)
		)}
		{@render row('Resource', line.resourceSku, `Machine ${line.machineId}`)}
		{@render row('Consumed', formatConsumedQuantities(line.consumedQuantities))}
		{#if line.quantities}
			{@render row(
				'Priced quantities',
				formatPricedQuantities(line.quantities)
			)}
		{/if}
		{@render row(
			'Content digest',
			line.contentDigest,
			`${line.sourceType} · ${line.sourceId}`,
			'break-all font-mono text-xs'
		)}
	</KeyValueList>
</div>
