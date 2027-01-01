<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { unmetDemandQueryOptions } from '#lib/api/listings.ts';
import type { ResourceCreateAction } from '#lib/components/resource/resource-header.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRefreshControl from '#lib/components/resource/resource-refresh-control.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import MachineListFilters from '#lib/features/machines/components/machine-list-filters.svelte';
import MachinesTable from '#lib/features/machines/components/machines-table.svelte';
import { unmetDemandLine } from '#lib/features/machines/lib/listing/unmet-demand.ts';
import { MachinesList } from '#lib/features/machines/state/machines-list.svelte.ts';
import ServerIcon from '~icons/keyline-icons/server-two-tone';

const WRITE_REQUIRED = 'Ask a member who manages machines';
const FIRST_RUN_LINE =
	'Add a machine to rent it out on the marketplace and earn USDC.';

const list = new MachinesList();
const demand = createQuery(() => ({
	...unmetDemandQueryOptions(),
	enabled: list.showsListing,
}));
const demandLine = $derived(
	demand.data?.[0]
		? `${unmetDemandLine(demand.data[0])} went unserved this week.`
		: null
);
const create = $derived<ResourceCreateAction>({
	label: 'Add machine',
	onSelect: list.openAdd,
	disabled: !list.canWrite,
	disabledReason: WRITE_REQUIRED,
});
</script>

{#snippet filterContent()}
	<MachineListFilters
		params={list.params}
		locationOptions={list.locationFilterOptions}
		showsListing={list.showsListing}
		onChange={list.updateFilters}
		onClear={list.clearFilters}
	/>
{/snippet}

{#snippet trailing()}
	<div class="hidden md:contents">
		<ResourceRefreshControl
			isRefreshing={list.machinesQuery.isFetching}
			onIntervalChange={(interval) => (list.refreshInterval = interval)}
			onRefresh={() => void list.machinesQuery.refetch()}
			value={list.refreshInterval}
		/>
	</div>
{/snippet}

{#snippet empty()}
	<ResourceListEmpty
		icon={ServerIcon}
		message="No machines yet"
		description={demandLine ?? FIRST_RUN_LINE}
		{create}
		search={list.search.value}
		filterCount={list.narrowingCount}
		filters={list.filterTags}
		resource="machines"
		onClear={list.clearQuery}
	/>
{/snippet}

<ResourceListPage
	title="Machines"
	filterTags={list.filterTags}
	onClearFilters={list.clearFilters}
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: 'Search machines',
	}}
	filter={{ content: filterContent, active: list.filterTags.length > 0 }}
	sort={list.sortConfig}
	views={list.segments.length > 1
		? {
				options: list.segments,
				value: list.params.view,
				onChange: list.setView,
			}
		: undefined}
	{trailing}
	{create}
	pending={list.machinesQuery.isFetching && !list.machinesQuery.isLoading}
>
	<ResourceRowContextMenu actionsFor={list.contextActions}>
		<MachinesTable
			machines={list.machines}
			hosts={list.hostsById}
			earned={list.earnedById}
			showsListing={list.showsListing}
			showsEarnings={list.showsEarnings}
			onToggleScheduling={list.handlers.onToggleScheduling}
			onDrainingChange={list.handlers.onDrainingChange}
			onRevokeIdentity={list.handlers.onRevokeIdentity}
			onDelete={list.handlers.onDelete}
			isPending={list.isPending}
			sortConfig={list.sortConfig}
			{empty}
			isLoading={list.machinesQuery.isLoading}
			isFetching={list.machinesQuery.isFetching}
			errorMessage={list.machinesQuery.isError
				? "Couldn't load machines"
				: undefined}
			onRetry={() => void list.machinesQuery.refetch()}
			onSelect={(machine) => list.openMachine(machine.id)}
			onOpenHealth={list.openHealth}
			onRowContextMenu={(_event, machineId) =>
				list.selection.retarget(machineId)}
			selectable={list.canDelete}
			bind:selectedRowIds={list.selection.ids}
			bulkActions={list.bulkActions}
			onDeleteSelection={list.canDelete ? list.requestBulkDelete : undefined}
		/>
	</ResourceRowContextMenu>
</ResourceListPage>
