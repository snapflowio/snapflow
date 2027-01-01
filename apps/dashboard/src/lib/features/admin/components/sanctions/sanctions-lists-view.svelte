<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { SanctionsListStatus } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import {
	emptyCell,
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	COUNT_COLUMN,
	LABEL_COLUMN,
	NAME_COLUMN,
	TIME_COLUMN,
	WIDE_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { heldUpdateLabel } from '#lib/features/admin/lib/lists/sanctions-lists-list.ts';
import { SANCTIONS_LIST_LABEL } from '#lib/features/admin/lib/sanctions-labels.ts';
import { SanctionsLists } from '#lib/features/admin/state/sanctions-lists.svelte.ts';
import { countLabel, formatCount } from '#lib/utils/format.ts';
import SanctionsList from '~icons/keyline-icons/file-text-two-tone';

const lists = new SanctionsLists();

const column = resourceColumnHelper<SanctionsListStatus>();
const columns = [
	column.accessor((status) => SANCTIONS_LIST_LABEL[status.source], {
		id: 'list',
		header: 'List',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: SANCTIONS_LIST_LABEL[row.original.source],
				tile: { icon: SanctionsList },
				secondary: row.original.version ?? undefined,
			}),
	}),
	column.accessor('partyCount', {
		id: 'parties',
		header: 'Parties',
		meta: COUNT_COLUMN,
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('addressCount', {
		id: 'addresses',
		header: 'Addresses',
		meta: { ...COUNT_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('publishedAt', {
		id: 'published',
		header: 'Published',
		meta: { ...TIME_COLUMN, visibleFrom: 'xl' },
		cell: ({ row }) => timestampCell(row.original.publishedAt),
	}),
	column.accessor('syncedAt', {
		id: 'synced',
		header: 'Synced',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.syncedAt),
	}),
	column.accessor(heldUpdateLabel, {
		id: 'held',
		header: 'Held update',
		meta: WIDE_COLUMN,
		cell: ({ getValue }) => {
			const held = getValue();
			return held ? resourceTextCell({ label: held }) : emptyCell();
		},
	}),
	column.accessor('approvedVersion', {
		id: 'approved',
		header: 'Approved',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) => {
			const approved = getValue();
			return approved ? resourceTextCell({ label: approved }) : emptyCell();
		},
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet actionsCell(status: SanctionsListStatus)}
	<ResourceRowActions
		label={`${SANCTIONS_LIST_LABEL[status.source]} actions`}
		actions={lists.listActions(status)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No list synced yet"
		resource="sanctions lists"
		search={lists.controls.search.value}
		filters={lists.controls.filterTags}
		onClear={lists.controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="Sanctions lists"
	controls={lists.controls}
	searchPlaceholder="Search lists"
>
	<ResourceDataTable
		caption="Sanctions lists"
		{columns}
		data={lists.lists}
		getRowId={(status) => status.source}
		rowLabel={(status) => SANCTIONS_LIST_LABEL[status.source]}
		sort={lists.controls.sort}
		sortConfig={lists.controls.sortConfig}
		isLoading={lists.listsQuery.isLoading}
		isFetching={lists.listsQuery.isRefetching}
		errorMessage={adminTableError(lists.listsQuery.error, 'sanctions lists')}
		empty={emptyState}
		footer={countLabel(lists.lists.length, 'list')}
		onRetry={() => void lists.listsQuery.refetch()}
	/>
</AdminListPage>
