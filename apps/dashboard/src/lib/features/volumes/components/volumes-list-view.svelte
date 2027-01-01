<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import VolumeDetailsPanel from '#lib/features/volumes/components/volume-details-panel.svelte';
import VolumesTable from '#lib/features/volumes/components/volumes-table.svelte';
import {
	VOLUME_SEARCH_PLACEHOLDER,
	VOLUME_STATE_OPTIONS,
} from '#lib/features/volumes/lib/volumes-list.ts';
import { VolumesList } from '#lib/features/volumes/state/volumes-list.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import Database from '~icons/keyline-icons/database-two-tone';

const list = new VolumesList();
const create = $derived<ResourceCreateAction>({
	label: 'New volume',
	onSelect: list.openCreate,
	disabled: !list.canWrite,
	disabledReason: 'You need volume write access',
});
</script>

{#snippet filters()}
	<ResourceFilterPanel
		quickFields={[
			{
				id: 'state',
				label: 'Status',
				options: VOLUME_STATE_OPTIONS,
				values: list.states,
				onChange: list.setStates,
			},
		]}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		icon={Database}
		message="No volumes yet"
		description="Volumes keep data that outlives a sandbox."
		{create}
		search={list.search.value}
		filterCount={list.narrowingTags.length}
		filters={list.narrowingTags}
		resource="volumes"
		onClear={list.clearSearchAndFilters}
	/>
{/snippet}

<ResourceListPage
	title="Volumes"
	filterTags={list.filterTags}
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: VOLUME_SEARCH_PLACEHOLDER,
	}}
	filter={{ active: list.filterTags.length > 0, content: filters }}
	sort={list.sortConfig}
	views={{
		options: list.segments,
		value: list.view,
		onChange: list.changeView,
	}}
	{create}
>
	<ResourceRowContextMenu
		actionsFor={list.contextActions}
		onTarget={list.selection.retarget}
	>
		<VolumesTable
			volumes={list.pagination.rows}
			isLoading={list.volumesQuery.isPending}
			isError={list.volumesQuery.isError}
			onRetry={() => void list.volumesQuery.refetch()}
			selectable={list.canDelete}
			bind:selectedRowIds={list.selection.ids}
			openVolumeId={list.panel.openId}
			onOpen={list.panel.open}
			rowActions={list.rowActions}
			bulkActions={list.bulkActions}
			onDeleteSelection={list.canDelete ? list.confirmBulkDelete : undefined}
			sortConfig={list.sortConfig}
			pagination={list.pagination.config}
			footer={pluralize(list.volumes.length, 'volume')}
			empty={emptyState}
		/>
	</ResourceRowContextMenu>
	<VolumeDetailsPanel
		open={list.panel.row !== null}
		volume={list.panel.lastRow}
		actions={list.panel.lastRow ? list.rowActions(list.panel.lastRow) : []}
		canWrite={list.canWrite}
		canDelete={list.canDelete}
		updating={list.updateMutation.isPending}
		onBackupEnabledChange={list.setBackupEnabled}
		onDeleteOldDisk={list.requestOldDiskDeletion}
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
	/>
</ResourceListPage>
