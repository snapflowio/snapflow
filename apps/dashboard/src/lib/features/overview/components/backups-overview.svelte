<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { STATUS_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const SERVICE_COLUMN_INDEX = 1;
const SERVICE_COLUMN_GROW = 1.5;
const SOURCE_SEPARATOR = ' · ';
</script>

<script lang="ts">
import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
import { renderSnippet } from '@tanstack/svelte-table';
import type { ListedBackup } from '#lib/api/backups.ts';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { backupColumns } from '#lib/features/backups/lib/backup-columns.ts';
import DeploymentStatusBadge from '#lib/features/deployments/components/deployment-status-badge.svelte';
import {
	backupKindLabel,
	backupPageHref,
	backupSource,
	backupTitle,
} from '#lib/features/overview/lib/overview-lists.ts';
import { BackupsOverview } from '#lib/features/overview/state/backups-overview.svelte.ts';
import ServiceSummaryCell from '#lib/features/services/components/service-summary-cell.svelte';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';

const list = new BackupsOverview();

const column = resourceColumnHelper<ListedBackup>();
const columns: ResourceColumnDefs<ListedBackup> = backupColumns<ListedBackup>({
	nameHeader: 'Backup',
	label: backupTitle,
	sublabel: (backup) =>
		[backupKindLabel(backup.kind), backupSource(backup)].join(SOURCE_SEPARATOR),
	destinationName: ({ destinationName }) => destinationName,
}).toSpliced(
	SERVICE_COLUMN_INDEX,
	0,
	column.display({
		id: 'service',
		header: 'Service',
		meta: { grow: SERVICE_COLUMN_GROW, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(serviceCell, row.original),
	}),
	column.display({
		id: 'run',
		header: 'Last run',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(runCell, row.original),
	})
);

function openBackup(backupId: string): void {
	const backup = list.shown.find(({ id }) => id === backupId);
	if (backup) void goto(backupPageHref(backup));
}
</script>

{#snippet serviceCell(backup: ListedBackup)}
	<ServiceSummaryCell service={backup.service} />
{/snippet}

{#snippet runCell(backup: ListedBackup)}
	{#if backup.lastRun}
		<DeploymentStatusBadge status={backup.lastRun.status} />
	{:else}
		<EmptyCell label="Never ran" />
	{/if}
{/snippet}

{#snippet filters()}
	<ResourceFilterPanel quickFields={list.fields} />
{/snippet}

{#snippet empty()}
	<ResourceListEmpty
		icon={ArchiveRestore}
		message="No backups yet"
		description="Scheduled database and volume backups of every service appear here."
		search={list.search.value}
		filterCount={list.filterTags.length}
		filters={list.filterTags}
		resource="backups"
		onClear={list.clearSearchAndFilters}
	/>
{/snippet}

<ResourceListPage
	title="Backups"
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: 'Search backups',
	}}
	filterTags={list.filterTags}
	filter={{ active: list.filterTags.length > 0, content: filters }}
>
	<ResourceDataTable
		caption="Backups"
		{columns}
		data={list.shown}
		getRowId={(backup) => backup.id}
		rowLabel={backupTitle}
		isLoading={list.isPending}
		isFetching={list.isFetching}
		errorMessage={list.isError ? "Couldn't load backups" : undefined}
		onRetry={list.refetch}
		onRowClick={openBackup}
		{empty}
		footer={pluralize(list.shown.length, 'backup')}
	/>
</ResourceListPage>
