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
import SnapshotDetailsPanel from '#lib/features/snapshots/components/snapshot-details-panel.svelte';
import SnapshotsTable from '#lib/features/snapshots/components/snapshots-table.svelte';
import {
	SNAPSHOT_SEARCH_PLACEHOLDER,
	SNAPSHOT_STATE_OPTIONS,
} from '#lib/features/snapshots/lib/snapshots-list.ts';
import { SnapshotsList } from '#lib/features/snapshots/state/snapshots-list.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import ImageUp from '~icons/keyline-icons/image-two-tone';

const list = new SnapshotsList();
const create = $derived<ResourceCreateAction>({
	label: 'New snapshot',
	onSelect: list.openCreate,
	disabled: !list.canCreate,
	disabledReason: 'You need snapshot write access',
});
</script>

{#snippet filters()}
	<ResourceFilterPanel
		quickFields={[
			{
				id: 'state',
				label: 'Status',
				options: SNAPSHOT_STATE_OPTIONS,
				values: list.states,
				onChange: list.setStates,
			},
		]}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		icon={ImageUp}
		message="No snapshots yet"
		description="Snapshots are the images your sandboxes start from."
		{create}
		search={list.search.value}
		filterCount={list.narrowingTags.length}
		filters={list.narrowingTags}
		resource="snapshots"
		onClear={list.clearSearchAndFilters}
	/>
{/snippet}

<ResourceListPage
	title="Snapshots"
	filterTags={list.filterTags}
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: SNAPSHOT_SEARCH_PLACEHOLDER,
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
		<SnapshotsTable
			snapshots={list.pagination.rows}
			isLoading={list.snapshotsQuery.isPending}
			isError={list.snapshotsQuery.isError}
			onRetry={() => void list.snapshotsQuery.refetch()}
			selectable={list.canWrite || list.canDelete}
			bind:selectedRowIds={list.selection.ids}
			openSnapshotId={list.panel.openId}
			onOpen={list.panel.open}
			rowActions={list.rowActions}
			quickActions={list.quickActions}
			bulkActions={list.bulkActions}
			onDeleteSelection={list.canDelete ? list.confirmBulkDelete : undefined}
			sortConfig={list.sortConfig}
			pagination={list.pagination.config}
			footer={pluralize(list.snapshots.length, 'snapshot')}
			empty={emptyState}
		/>
	</ResourceRowContextMenu>
	<SnapshotDetailsPanel
		open={list.panel.row !== null}
		snapshot={list.panel.lastRow}
		actions={list.panel.lastRow ? list.rowActions(list.panel.lastRow) : []}
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
	/>
</ResourceListPage>
