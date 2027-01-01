<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { type Machine, MachineState } from '@snapflow/api-client';
import { renderComponent, renderSnippet } from '@tanstack/svelte-table';
import ResourceFilterField from '#lib/components/resource/filter/resource-filter-field.svelte';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRefreshControl from '#lib/components/resource/resource-refresh-control.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	emptyCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	BADGE_COLUMN,
	LABEL_COLUMN,
	TAG_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import ChipCombobox from '#lib/components/ui/chip/chip-combobox.svelte';
import MachineRevocationDetails from '#lib/features/admin/components/machines/machine-revocation-details.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { AdminMachinesList } from '#lib/features/admin/state/machines-list.svelte.ts';
import { formatLocation } from '#lib/features/locations/lib/location-format.ts';
import {
	machineCapacityColumn,
	machineCheckedColumn,
	machineNameColumn,
	machineStateColumn,
} from '#lib/features/machines/lib/list/machine-table-columns.ts';
import {
	machineSchedulingLabel,
	machineServiceState,
} from '#lib/features/machines/lib/machine-format.ts';
import {
	MACHINE_REVOCATION_BADGE_STATE,
	MACHINE_REVOCATION_STATE_LABEL,
} from '#lib/features/machines/lib/machine-revocation.ts';
import { countLabel } from '#lib/utils/format.ts';

const RESOURCE_LABEL = 'machines';
const SCHEDULING_STATE = {
	AVAILABLE: 'available',
	PAUSED: 'paused',
} as const;

const list = new AdminMachinesList();
const controls = $derived(list.controls);

const column = resourceColumnHelper<Machine>();
const columns: ResourceColumnDefs<Machine> = [
	machineNameColumn((machine) => machine.appVersion),
	machineStateColumn(),
	column.accessor((machine) => formatLocation(machine.location) ?? '', {
		id: 'location',
		header: 'Location',
		meta: { ...TAG_COLUMN, visibleFrom: '3xl' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() || null }),
	}),
	machineCapacityColumn('lg'),
	column.display({
		id: 'services',
		header: 'Services',
		meta: LABEL_COLUMN,
		cell: ({ row }) =>
			renderComponent(ResourceStateBadge, {
				state: machineServiceState(row.original),
			}),
	}),
	column.display({
		id: 'scheduling',
		header: 'Scheduling',
		meta: BADGE_COLUMN,
		cell: ({ row }) =>
			row.original.state === MachineState.Decommissioned
				? emptyCell()
				: renderComponent(ResourceStateBadge, {
						state: row.original.unschedulable
							? SCHEDULING_STATE.PAUSED
							: SCHEDULING_STATE.AVAILABLE,
						label: machineSchedulingLabel(row.original),
					}),
	}),
	column.display({
		id: 'revocation',
		header: 'Revocation',
		meta: { ...BADGE_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) => {
			const revocation = list.revocationOf(row.original.id);
			return revocation
				? renderComponent(ResourceStateBadge, {
						state: MACHINE_REVOCATION_BADGE_STATE[revocation.state],
						label: MACHINE_REVOCATION_STATE_LABEL[revocation.state],
					})
				: emptyCell();
		},
	}),
	machineCheckedColumn(),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];
</script>

{#snippet actionsCell(machine: Machine)}
	<ResourceRowActions
		label={`${machine.name} actions`}
		actions={list.machineActions(machine)}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.panel.row}
		{const machine = $derived(list.panel.row)}
		<ResourceRowActions
			label={`${machine.name} actions`}
			actions={list.machineActions(machine)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.row !== null}
		title="Machine"
		resourceId={list.panel.row?.id}
		resourceIdLabel="Copy machine ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.panel.row}
			<MachineRevocationDetails machine={list.panel.row} />
		{/if}
	</ResourceDetailsPanel>
{/snippet}

{#snippet refreshControl()}
	<ResourceRefreshControl
		isRefreshing={list.machinesQuery.isFetching}
		onIntervalChange={list.setRefreshInterval}
		onRefresh={() => void list.machinesQuery.refetch()}
		value={list.refreshInterval}
	/>
{/snippet}

{#snippet filterContent()}
	<ResourceFilterPanel>
		{#each controls.filterFields as field (field.id)}
			<ResourceFilterField label={field.label}>
				<ChipCombobox
					multiple
					fullWidth
					aria-label={field.label}
					placeholder={`All ${field.label.toLowerCase()}`}
					options={field.options}
					value={[...field.values]}
					onChange={(values) => field.onChange(values)}
				/>
			</ResourceFilterField>
		{/each}
	</ResourceFilterPanel>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No machines yet"
		resource={RESOURCE_LABEL}
		search={controls.search.value}
		filterCount={controls.filterTags.length}
		filters={controls.filterTags}
		onClear={controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="Machines"
	{controls}
	searchPlaceholder="Search machines"
	filter={controls.filterFields.length > 0 ? filterContent : undefined}
	trailing={refreshControl}
>
	<ResourceRowContextMenu
		actionsFor={(rowId) =>
			rowId === null ? [] : list.machineRowActions(rowId)}
	>
		<ResourceDataTable
			caption="Machines"
			{columns}
			data={list.machines}
			getRowId={(machine) => machine.id}
			rowLabel={(machine) => machine.name}
			sort={controls.sort}
			sortConfig={controls.sortConfig}
			isLoading={list.machinesQuery.isLoading}
			isFetching={list.machinesQuery.isFetching}
			empty={emptyState}
			footer={countLabel(list.machines.length, 'machine')}
			onRetry={() => void list.machinesQuery.refetch()}
			selectedRowId={list.panel.openId}
			onRowClick={list.panel.open}
			rowContextMenu
			overlay={detailsPanel}
			errorMessage={adminTableError(list.machinesQuery.error, RESOURCE_LABEL)}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
