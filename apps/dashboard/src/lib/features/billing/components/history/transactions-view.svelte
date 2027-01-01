<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ACCOUNT_CHANGES_LABEL = 'Account changes';
</script>

<script lang="ts">
import { type EscrowEvent, SettlementParty } from '@snapflow/api-client';
import { createInfiniteQuery, keepPreviousData } from '@tanstack/svelte-query';
import {
	CURSOR_PAGE_SIZE,
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { getPublicConfig } from '#lib/api/public-config.ts';
import { escrowEventsInfiniteQueryOptions } from '#lib/api/settlement/escrow.ts';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceFilterToggle from '#lib/components/resource/filter/resource-filter-toggle.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { copyWithToast } from '#lib/components/ui/clipboard/copy-with-toast.ts';
import {
	CUSTOMER_MONEY_EVENT_KINDS,
	escrowEventLabel,
} from '#lib/features/billing/lib/escrow/escrow-event.ts';
import {
	TRANSACTION_PARAM,
	transactionsSearchSchema,
} from '#lib/features/billing/lib/usage/billing-transactions.ts';
import { monthKey } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import {
	RECEIPT_FORMATS,
	ReceiptDownload,
} from '#lib/features/billing/state/receipt-download.svelte.ts';
import {
	explorerName,
	explorerTransactionUrl,
	openExplorer,
} from '#lib/features/wallet/lib/explorer.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import ArrowLeftRight from '~icons/keyline-icons/arrow-left-right-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Download from '~icons/keyline-icons/download-two-tone';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';
import EscrowEventsTable from '../payments/escrow-events-table.svelte';
import EscrowEventDetails from './escrow-event-details.svelte';

const { chainId } = getPublicConfig().settlement;
const params = new SearchParams(transactionsSearchSchema);
const accountChanges = $derived(params.current.changes);
const receipts = new ReceiptDownload();
const [pdfReceipt] = RECEIPT_FORMATS;

const events = createInfiniteQuery(() => ({
	...escrowEventsInfiniteQueryOptions({
		limit: CURSOR_PAGE_SIZE,
		role: SettlementParty.Customer,
		kind: accountChanges ? undefined : [...CUSTOMER_MONEY_EVENT_KINDS],
	}),
	...cursorPages,
	placeholderData: keepPreviousData,
}));
const rows = $derived(cursorPageItems(events.data));
const panel = new OpenRowParam(
	() => rows,
	(event) => event.id,
	{ param: TRANSACTION_PARAM, closeWithBack: true }
);

function rowActions(event: EscrowEvent): ResourceRowAction[] {
	const href = explorerTransactionUrl(chainId, event.transactionHash);
	const month = monthKey(new Date(event.blockTimestamp));
	return [
		{
			label: 'Copy hash',
			icon: Copy,
			onSelect: () => void copyWithToast(event.transactionHash, 'hash'),
		},
		{
			label: `View on ${explorerName(chainId)}`,
			icon: SquareArrowOutUpRight,
			visible: href !== null,
			onSelect: () => {
				if (href) openExplorer(href);
			},
		},
		{
			label: pdfReceipt.label,
			icon: Download,
			visible: receipts.available,
			disabledReason: receipts.disabledReason(month),
			onSelect: () => receipts.download(month, pdfReceipt.format),
		},
	];
}

const filterTags = $derived<ResourceFilterTag[]>(
	accountChanges
		? [
				{
					field: ACCOUNT_CHANGES_LABEL,
					value: 'Shown',
					onRemove: () => void params.update({ changes: undefined }),
				},
			]
		: []
);
</script>

{#snippet filterPanel()}
	<ResourceFilterPanel>
		<ResourceFilterToggle
			label={ACCOUNT_CHANGES_LABEL}
			checked={accountChanges}
			onCheckedChange={(changes) =>
				void params.update({ changes: changes || undefined })}
		/>
	</ResourceFilterPanel>
{/snippet}

{#snippet empty()}
	<EmptyState
		icon={ArrowLeftRight}
		bordered={false}
		title="No transactions yet"
	>
		<p>Deposits, withdrawals and charges show up here.</p>
	</EmptyState>
{/snippet}

<ResourceListPage
	title="Transactions"
	{filterTags}
	filter={{ active: accountChanges, content: filterPanel }}
>
	<EscrowEventsTable
		caption="Transactions"
		events={rows}
		errorMessage={events.isError ? "Couldn't load transactions" : undefined}
		isLoading={events.isLoading}
		isFetching={events.isFetching}
		onRetry={() => void events.refetch()}
		{empty}
		hasMore={events.hasNextPage}
		loadingMore={events.isFetchingNextPage}
		onLoadMore={() => void events.fetchNextPage()}
		selectedRowId={panel.openId}
		onRowClick={panel.open}
		{rowActions}
	/>
	<ResourceDetailsPanel
		open={panel.row !== null}
		title={panel.row ? escrowEventLabel(panel.row) : 'Transaction'}
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#if panel.row}
			{#key panel.row.id}
				<EscrowEventDetails escrowEvent={panel.row} />
			{/key}
		{/if}
	</ResourceDetailsPanel>
</ResourceListPage>
