<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { HostReduction } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import {
	LABEL_COLUMN,
	MONEY_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	REDUCTION_REASON_LABEL,
	reductionStatus,
	reductionTakenMicroUsd,
	statusLabelProps,
} from '#lib/features/earnings/lib/earnings-status.ts';
import { countLabel } from '#lib/utils/format.ts';
import ShieldCheck from '~icons/keyline-icons/shield-check-two-tone';

interface EarningsReductionsTableProps {
	reductions: readonly HostReduction[];
	isLoading: boolean;
	isFetching: boolean;
	errorMessage: string | undefined;
	onRetry: () => void;
}

let {
	reductions,
	isLoading,
	isFetching,
	errorMessage,
	onRetry,
}: EarningsReductionsTableProps = $props();

const column = resourceColumnHelper<HostReduction>();

const columns: ResourceColumnDefs<HostReduction> = [
	column.display({
		id: 'date',
		header: 'Date',
		meta: TIME_COLUMN,
		cell: ({ row }) => renderSnippet(dateCell, row.original),
	}),
	column.display({
		id: 'reason',
		header: 'Reason',
		meta: { grow: 1 },
		cell: ({ row }) => REDUCTION_REASON_LABEL[row.original.reason],
	}),
	column.display({
		id: 'reference',
		header: 'Reference',
		meta: { ...LABEL_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => renderSnippet(referenceCell, row.original),
	}),
	column.display({
		id: 'refund',
		header: 'Customer refund',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ row }) => renderSnippet(refundCell, row.original),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: { ...STATUS_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'amount',
		header: 'Amount',
		meta: { ...MONEY_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(amountCell, row.original),
	}),
];
</script>

{#snippet dateCell(reduction: HostReduction)}
	<Timestamp value={reduction.createdAt} />
{/snippet}

{#snippet referenceCell(reduction: HostReduction)}
	<CopyableText value={reduction.ref} label="Copy reference" />
{/snippet}

{#snippet refundCell(reduction: HostReduction)}
	{#if reduction.customerRefundId}
		<CopyableText value={reduction.customerRefundId} label="Copy refund ID" />
	{:else}
		<EmptyCell />
	{/if}
{/snippet}

{#snippet statusCell(reduction: HostReduction)}
	<StatusLabel {...statusLabelProps(reductionStatus(reduction))} />
{/snippet}

{#snippet amountCell(reduction: HostReduction)}
	<Money
		microUsd={reductionTakenMicroUsd(reduction)}
		class="text-(--text-primary)"
	/>
{/snippet}

{#snippet empty()}
	<EmptyState icon={ShieldCheck} bordered={false} title="No reductions">
		<p>
			Snapflow takes back locked earnings only for work a machine did not
			deliver, fraud, reversed payments, metering errors, or when the law
			requires it.
		</p>
	</EmptyState>
{/snippet}

<ResourceDataTable
	caption="Reductions"
	footer={countLabel(reductions.length, 'reduction')}
	{columns}
	data={reductions}
	getRowId={(reduction) => reduction.id}
	rowLabel={(reduction) => REDUCTION_REASON_LABEL[reduction.reason]}
	{isLoading}
	{isFetching}
	{errorMessage}
	{onRetry}
	{empty}
/>
