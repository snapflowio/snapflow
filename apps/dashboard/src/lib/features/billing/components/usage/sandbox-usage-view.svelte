<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { BillingSandboxUsage } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import { MONEY_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';

const column = resourceColumnHelper<BillingSandboxUsage>();
const NAME_COLUMN_GROW = 2;
const SHARE_COLUMN_WIDTH = 152;
</script>

<script lang="ts">
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import { resourceNameCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import Money from '#lib/components/ui/money.svelte';
import { BILLING_EVIDENCE_PENDING_LABEL as VERIFYING_LABEL } from '#lib/features/billing/lib/usage/billing-evidence.ts';
import {
	DELETED_SANDBOX_LABEL,
	sandboxUsageTitle,
} from '#lib/features/billing/lib/usage/billing-usage.ts';
import { SandboxUsageList } from '#lib/features/billing/state/sandbox-usage-list.svelte.ts';
import { UsageSelection } from '#lib/features/billing/state/usage-selection.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';
import Gauge from '~icons/keyline-icons/gauge-two-tone';
import SandboxUsageChargesView from './sandbox-usage-charges-view.svelte';
import UsagePage from './usage-page.svelte';
import UsageShare from './usage-share.svelte';

const selection = new UsageSelection();

const list = new SandboxUsageList(() => selection.range);
const query = list.query;
const openRow = $derived(
	list.usage.find((row) => row.sandboxId === list.panel.openId) ?? null
);
const usageCount = $derived(
	countLabel(list.usage.length, 'sandbox', 'sandboxes', query.hasNextPage)
);

function sublabel(row: BillingSandboxUsage): string | undefined {
	if (!row.sandboxName) return DELETED_SANDBOX_LABEL;
	return row.evidence.pending > 0 ? VERIFYING_LABEL : undefined;
}

const columns = [
	column.accessor('sandboxName', {
		id: 'sandbox',
		header: 'Sandbox',
		meta: { grow: NAME_COLUMN_GROW },
		cell: ({ row }) =>
			resourceNameCell({
				name: sandboxUsageTitle(row.original),
				tile: { icon: AppWindowTerminal },
				secondary: sublabel(row.original),
			}),
	}),
	column.display({
		id: 'share',
		header: 'Share',
		meta: { width: SHARE_COLUMN_WIDTH },
		cell: ({ row }) => renderSnippet(shareCell, row.original),
	}),
	column.accessor('totalMicroUsd', {
		id: 'total',
		header: 'Total',
		meta: { ...MONEY_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(totalCell, row.original),
	}),
];
</script>

{#snippet totalCell(row: BillingSandboxUsage)}
	<Money class="text-(--text-primary)" microUsd={row.totalMicroUsd} />
{/snippet}

{#snippet shareCell(row: BillingSandboxUsage)}
	<UsageShare microUsd={row.totalMicroUsd} totalMicroUsd={list.totalMicroUsd} />
{/snippet}

{#snippet empty()}
	<EmptyState icon={Gauge} bordered={false} title={selection.emptyMessage}>
		<p>Every sandbox you run shows up here with what it cost.</p>
	</EmptyState>
{/snippet}

{#snippet footer()}
	<span>{usageCount}</span>
	<span aria-hidden="true">·</span>
	<span class="flex items-center gap-1">
		<Money class="text-(--text-primary)" microUsd={list.totalMicroUsd} />
		total
	</span>
{/snippet}

<UsagePage
	title="Sandbox usage"
	{selection}
	{query}
	empty={list.usage.length === 0}
>
	<ResourceDataTable
		caption="Usage by sandbox"
		{columns}
		data={list.usage}
		getRowId={(row) => row.sandboxId}
		rowLabel={(row) => `Open ${sandboxUsageTitle(row)}`}
		rowDimmed={() => query.isPlaceholderData}
		selectedRowId={list.panel.openId}
		onRowClick={list.panel.open}
		isLoading={query.isLoading}
		isFetching={query.isFetching}
		errorMessage={query.isError ? "Couldn't load usage" : undefined}
		onRetry={() => void query.refetch()}
		{empty}
		{footer}
		hasMore={query.hasNextPage}
		loadingMore={query.isFetchingNextPage}
		onLoadMore={() => void query.fetchNextPage()}
	/>
	<ResourceDetailsPanel
		open={list.panel.openId !== null}
		title={openRow ? sandboxUsageTitle(openRow) : 'Sandbox usage'}
		width="wide"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
	>
		{#if list.panel.openId}
			{#key list.panel.openId}
				<SandboxUsageChargesView
					sandboxId={list.panel.openId}
					range={selection.range}
				/>
			{/key}
		{/if}
	</ResourceDetailsPanel>
</UsagePage>
