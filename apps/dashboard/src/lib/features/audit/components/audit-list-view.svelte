<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const SOURCE_COLUMN_WIDTH = 120;
const ACTION_COLUMN_GROW = 1.5;
</script>

<script lang="ts">
import ScrollText from '@lucide/svelte/icons/scroll-text';
import type { AuditLog } from '@snapflow/api-client';
import { AuditOrigin } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import { renderSnippet } from '@tanstack/svelte-table';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import ResourceFilterPanel from '#lib/components/resource/filter/resource-filter-panel.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRefreshControl from '#lib/components/resource/resource-refresh-control.svelte';
import { resourceTextCell } from '#lib/components/resource/table/resource-cells.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import {
	copyableCell,
	timestampCell,
} from '#lib/components/resource/table/rich-cells.ts';
import IdentityTile from '#lib/components/ui/avatar/identity-tile.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDateRangePicker from '#lib/components/ui/chip/chip-date-range-picker.svelte';
import AuditEventDetails from '#lib/features/audit/components/audit-event-details.svelte';
import {
	AUDIT_ORIGIN_LABEL,
	auditActionLabel,
	auditActorGlyph,
	auditActorLabel,
	auditFailed,
	auditOrigin,
} from '#lib/features/audit/lib/audit-event.ts';
import { AuditList } from '#lib/features/audit/state/audit-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';

const list = new AuditList();
const panel = list.panel;

const column = resourceColumnHelper<AuditLog>();
const columns: ResourceColumnDefs<AuditLog> = [
	column.accessor('createdAt', {
		id: 'time',
		header: 'Time',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.accessor('action', {
		header: 'Action',
		meta: { grow: ACTION_COLUMN_GROW },
		cell: ({ row }) => renderSnippet(actionCell, row.original),
	}),
	column.display({
		id: 'actor',
		header: 'Actor',
		meta: { grow: 1, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(actorCell, row.original),
	}),
	column.display({
		id: 'target',
		header: 'Resource',
		meta: { grow: 1, visibleFrom: 'xl' },
		cell: ({ row }) => copyableCell(row.original.targetId, 'Copy resource ID'),
	}),
	column.display({
		id: 'via',
		header: 'Source',
		meta: { width: SOURCE_COLUMN_WIDTH, visibleFrom: 'lg' },
		cell: ({ row }) =>
			resourceTextCell({
				label: AUDIT_ORIGIN_LABEL[auditOrigin(row.original)],
			}),
	}),
];
</script>

{#snippet actorCell(entry: AuditLog)}
	<span class="flex min-w-0 items-center gap-2">
		<IdentityTile name={auditActorGlyph(entry)} size="sm" />
		<span
			class={[
				'truncate',
				auditOrigin(entry) === AuditOrigin.API_KEY && 'font-mono text-xs',
			]}
		>
			{auditActorLabel(entry)}
		</span>
	</span>
{/snippet}

{#snippet actionCell(entry: AuditLog)}
	<span class="flex min-w-0 items-center gap-2">
		<span class="truncate">{auditActionLabel(entry)}</span>
		{#if auditFailed(entry)}
			<Badge variant="error" size="sm">Failed</Badge>
		{/if}
	</span>
{/snippet}

{#snippet refreshControl()}
	<ResourceRefreshControl
		isRefreshing={list.auditQuery.isFetching}
		onIntervalChange={list.setRefreshInterval}
		onRefresh={list.refetch}
		pausedReason={list.autoRefreshPausedReason}
		value={list.refreshInterval}
	/>
{/snippet}

{#snippet filterContent()}
	<ResourceFilterPanel quickFields={list.quickFields} />
{/snippet}

{#snippet toolbarTrailing()}
	<div class="flex max-w-[100cqw] flex-wrap items-center gap-2">
		{@render refreshControl()}
		<ChipDateRangePicker
			variant="ghost"
			class="max-w-full"
			startDate={list.from}
			endDate={list.to}
			showTime
			disabled={list.auditQuery.isLoading}
			onRangeChange={list.changeRange}
		/>
	</div>
{/snippet}

{#snippet emptyState()}
	{#if list.filtered}
		<EmptyState
			icon={ScrollText}
			bordered={false}
			title="No events match these filters"
		>
			{#snippet actions()}
				<Chip variant="secondary" onclick={list.clearFilters}>
					Clear filters
				</Chip>
			{/snippet}
		</EmptyState>
	{:else}
		<EmptyState icon={ScrollText} bordered={false} title="No events yet" />
	{/if}
{/snippet}

<ResourceListPage
	title="Audit log"
	filterTags={list.filterTags}
	onClearFilters={list.clearFilters}
	search={{
		value: list.search.value,
		onChange: (value) => (list.search.value = value),
		placeholder: 'Search events',
	}}
	filter={{ content: filterContent, active: list.fieldFiltersActive }}
	trailing={toolbarTrailing}
>
	<ResourceDataTable
		caption="Audit log"
		{columns}
		data={list.events}
		getRowId={(event) => event.id}
		rowLabel={auditActionLabel}
		selectedRowId={panel.row?.id ?? null}
		onRowClick={panel.open}
		isLoading={list.auditQuery.isLoading}
		isFetching={list.auditQuery.isFetching}
		errorMessage={list.auditQuery.isError
			? "Couldn't load the audit log"
			: undefined}
		empty={emptyState}
		footer={countLabel(
			list.events.length,
			'event',
			undefined,
			list.auditQuery.hasNextPage
		)}
		onRetry={list.refetch}
		hasMore={list.auditQuery.hasNextPage}
		loadingMore={list.auditQuery.isFetchingNextPage}
		onLoadMore={list.loadMore}
	/>
	<ResourceDetailsPanel
		open={panel.row !== null}
		title={panel.row ? auditActionLabel(panel.row) : 'Event'}
		resourceId={panel.row?.id}
		resourceIdLabel="Copy event ID"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#if panel.row}
			<AuditEventDetails auditEvent={panel.row} />
		{/if}
	</ResourceDetailsPanel>
</ResourceListPage>
