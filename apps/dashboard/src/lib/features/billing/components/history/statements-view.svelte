<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { BillingStatementSummary } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import { BADGE_COLUMN } from '#lib/components/resource/table/resource-columns.ts';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';

const STATEMENT_PARAM = 'statement';
const PERIOD_COLUMN_GROW = 1;
const DATES_COLUMN_GROW = 2;
const column = resourceColumnHelper<BillingStatementSummary>();
</script>

<script lang="ts">
import { ClientPagination } from '#lib/components/resource/resource-client-pagination.svelte.ts';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import Notice from '#lib/components/ui/notice.svelte';
import StatementDetailsModal from '#lib/features/billing/components/details/statement-details-modal.svelte';
import { DETAILS_SHEET_OPTIONS } from '#lib/features/billing/lib/details-sheet.ts';
import {
	formatStatementMonth,
	formatStatementPeriod,
} from '#lib/features/billing/lib/usage/format.ts';
import { openRowSheet } from '#lib/features/billing/state/open-row-sheet.svelte.ts';
import {
	RECEIPT_FORMATS,
	ReceiptDownload,
} from '#lib/features/billing/state/receipt-download.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { pluralize } from '#lib/utils/text.ts';
import { resolve } from '$app/paths';
import Download from '~icons/keyline-icons/download-two-tone';
import FileText from '~icons/keyline-icons/file-text-two-tone';

const receipts = new ReceiptDownload();
const statements = $derived(receipts.statements);
const rows = $derived(statements.data ?? []);
const needsDetails = $derived(
	receipts.available &&
		receipts.profile.data !== undefined &&
		!receipts.hasDetails
);
const pages = new ClientPagination(
	() => rows,
	() => rows.length
);
const panel = new OpenRowParam(
	() => rows,
	(statement) => statement.month,
	{ param: STATEMENT_PARAM, closeWithBack: true }
);

openRowSheet(panel, ({ month }) =>
	modals.open(StatementDetailsModal, { month }, DETAILS_SHEET_OPTIONS)
);

function actionsFor(statement: BillingStatementSummary): ResourceRowAction[] {
	return [
		{
			label: 'Open statement',
			icon: FileText,
			onSelect: () => panel.open(statement.month),
		},
		...RECEIPT_FORMATS.map((option) => ({
			label: option.label,
			icon: Download,
			visible: receipts.available,
			disabledReason: receipts.disabledReason(statement.month),
			onSelect: () => receipts.download(statement.month, option.format),
		})),
	];
}

const columns = [
	column.accessor('month', {
		id: 'period',
		header: 'Period',
		meta: { grow: PERIOD_COLUMN_GROW },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatStatementMonth(getValue()) }),
	}),
	column.display({
		id: 'dates',
		header: 'Dates',
		meta: { grow: DATES_COLUMN_GROW },
		cell: ({ row }) =>
			resourceTextCell({
				label: `${formatStatementPeriod(row.original.periodStart, row.original.periodEnd)} UTC`,
			}),
	}),
	column.accessor('open', {
		id: 'status',
		header: 'Status',
		meta: { ...BADGE_COLUMN, compact: true },
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet statusCell(statement: BillingStatementSummary)}
	<Badge size="sm" variant={statement.open ? 'neutral' : 'success'}>
		{statement.open ? 'In progress' : 'Closed'}
	</Badge>
{/snippet}

{#snippet actionsCell(statement: BillingStatementSummary)}
	<ResourceRowActions
		label={`Actions for the ${formatStatementMonth(statement.month)} statement`}
		actions={actionsFor(statement)}
	/>
{/snippet}

{#snippet addDetails()}
	<Chip
		size="compact"
		variant="secondary"
		href={resolve(Path.SETTINGS_BILLING)}
	>
		Add details
	</Chip>
{/snippet}

<ResourceListPage title="Statements">
	{#if needsDetails}
		<Notice
			title="Add billing details to download receipts"
			action={addDetails}
		/>
	{/if}
	<ResourceDataTable
		caption="Statements"
		{columns}
		data={pages.rows}
		getRowId={(statement) => statement.month}
		rowLabel={(statement) =>
			`Open the ${formatStatementMonth(statement.month)} statement`}
		selectedRowId={panel.openId}
		onRowClick={panel.open}
		isLoading={statements.isLoading}
		isFetching={statements.isFetching}
		errorMessage={statements.isError ? "Couldn't load statements" : undefined}
		onRetry={() => void statements.refetch()}
		emptyMessage="No statements yet"
		emptyIcon={FileText}
		pagination={pages.config}
		footer={pluralize(rows.length, 'statement')}
	/>
</ResourceListPage>
