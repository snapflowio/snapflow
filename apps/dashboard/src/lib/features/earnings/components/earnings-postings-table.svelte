<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ReceiptText from '@lucide/svelte/icons/receipt-text';
import type { HostPosting } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import {
	MONEY_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	postingStatus,
	statusLabelProps,
} from '#lib/features/earnings/lib/earnings-status.ts';
import type { EarningsPostings } from '#lib/features/earnings/state/earnings-postings.svelte.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import PostingDetailsPanel from './posting-details-panel.svelte';

interface EarningsPostingsTableProps {
	postings: EarningsPostings;
	machineName: (machineId: string | null) => string;
	filtered: boolean;
	onClearFilter: () => void;
}

let {
	postings,
	machineName,
	filtered,
	onClearFilter,
}: EarningsPostingsTableProps = $props();

const LOCK_STATUS_COLUMN_PX = 200;

const column = resourceColumnHelper<HostPosting>();

const columns: ResourceColumnDefs<HostPosting> = [
	column.display({
		id: 'date',
		header: 'Posted',
		meta: TIME_COLUMN,
		cell: ({ row }) => renderSnippet(dateCell, row.original),
	}),
	column.display({
		id: 'machine',
		header: 'Machine',
		meta: { grow: 1 },
		cell: ({ row }) => renderSnippet(machineCell, row.original),
	}),
	column.display({
		id: 'status',
		header: 'Status',
		meta: { width: LOCK_STATUS_COLUMN_PX, visibleFrom: 'md' },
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

{#snippet dateCell(posting: HostPosting)}
	{#if posting.postedAt}
		<Timestamp value={posting.postedAt} />
	{:else}
		<EmptyCell />
	{/if}
{/snippet}

{#snippet machineCell(posting: HostPosting)}
	<OverflowText text={machineName(posting.machineId)} />
{/snippet}

{#snippet statusCell(posting: HostPosting)}
	<StatusLabel {...statusLabelProps(postingStatus(posting, minuteClock.now))} />
{/snippet}

{#snippet amountCell(posting: HostPosting)}
	<Money microUsd={posting.amountMicroUsd} class="text-(--text-primary)" />
{/snippet}

{#snippet empty()}
	<EmptyState
		icon={ReceiptText}
		bordered={false}
		title={filtered ? 'No postings for this machine yet' : 'No postings yet'}
	>
		<p>
			Snapflow posts what it pays you once the customer payment is collected.
		</p>
		{#snippet actions()}
			{#if filtered}
				<Chip variant="secondary" onclick={onClearFilter}>
					Show all machines
				</Chip>
			{/if}
		{/snippet}
	</EmptyState>
{/snippet}

<ResourceDataTable
	caption="Postings"
	footer={countLabel(
		postings.postings.length,
		'posting',
		undefined,
		postings.query.hasNextPage
	)}
	{columns}
	data={postings.postings}
	getRowId={(posting) => posting.id}
	rowLabel={(posting) => machineName(posting.machineId)}
	isLoading={postings.query.isLoading}
	isFetching={postings.query.isFetching && !postings.query.isFetchingNextPage}
	errorMessage={postings.query.isError ? "Couldn't load postings" : undefined}
	onRetry={() => void postings.query.refetch()}
	{empty}
	selectedRowId={postings.openId}
	onRowClick={postings.open}
	hasMore={postings.query.hasNextPage}
	loadingMore={postings.query.isFetchingNextPage}
	onLoadMore={() => void postings.query.fetchNextPage()}
/>

<PostingDetailsPanel
	posting={postings.openPosting}
	{machineName}
	onClose={postings.close}
/>
