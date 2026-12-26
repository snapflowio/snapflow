<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AdminOrganization } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	COUNT_COLUMN,
	MONEY_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TAG_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import {
	moneyCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	adminOrganizationStatus,
	adminOrganizationStatusId,
	organizationTypeLabel,
} from '#lib/features/admin/lib/organization-status.ts';
import { OrganizationsList } from '#lib/features/admin/state/organizations-list.svelte.ts';
import { countLabel, formatCount } from '#lib/utils/format.ts';

const list = new OrganizationsList();

const column = resourceColumnHelper<AdminOrganization>();
const columns = [
	column.accessor('name', {
		id: 'name',
		header: 'Organization',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name,
				avatar: true,
				secondary: row.original.slug,
			}),
	}),
	column.accessor(organizationTypeLabel, {
		id: 'type',
		header: 'Type',
		meta: { ...TAG_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor(adminOrganizationStatusId, {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor('memberCount', {
		id: 'members',
		header: 'Members',
		meta: { ...COUNT_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor(
		(organization) => Number(organization.creditBalanceMicroUsd),
		{
			id: 'balance',
			header: 'Balance',
			meta: MONEY_COLUMN,
			cell: ({ row }) => moneyCell(row.original.creditBalanceMicroUsd),
		}
	),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Created',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet statusCell(organization: AdminOrganization)}
	{const status = $derived(adminOrganizationStatus(organization))}
	<Badge size="sm" variant={status.variant}>{status.label}</Badge>
{/snippet}

{#snippet actionsCell(organization: AdminOrganization)}
	<ResourceRowActions
		label={`${organization.name} actions`}
		actions={list.actions.rowActions(organization)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No organizations yet"
		resource="organizations"
		search={list.controls.query}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="Organizations"
	controls={list.controls}
	searchPlaceholder="Search organizations"
>
	<ResourceRowContextMenu
		actionsFor={(rowId) =>
			rowId === null ? [] : list.organizationRowActions(rowId)}
	>
		<ResourceDataTable
			caption="Organizations"
			{columns}
			data={list.organizations}
			getRowId={(organization) => organization.id}
			rowLabel={(organization) => organization.name}
			rowDimmed={(organization) => organization.deletedAt !== null}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			isLoading={list.organizationsQuery.isLoading}
			isFetching={list.organizationsQuery.isRefetching}
			errorMessage={adminTableError(
				list.organizationsQuery.error,
				'organizations'
			)}
			empty={emptyState}
			footer={countLabel(
				list.organizations.length,
				'organization',
				undefined,
				list.organizationsQuery.hasNextPage
			)}
			onRetry={() => void list.organizationsQuery.refetch()}
			onRowClick={list.openOrganization}
			rowContextMenu
			hasMore={list.organizationsQuery.hasNextPage}
			loadingMore={list.organizationsQuery.isFetchingNextPage}
			onLoadMore={() => void list.organizationsQuery.fetchNextPage()}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
