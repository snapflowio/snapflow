<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { BannedHardware } from '@snapflow/api-client';
import {
	createInfiniteQuery,
	createMutation,
	keepPreviousData,
} from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	bannedHardwareInfiniteQueryOptions,
	liftHardwareBanMutationOptions,
} from '#lib/api/admin/host-trust.ts';
import {
	CURSOR_PAGE_SIZE,
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	GROW_COLUMN,
	NAME_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	adminServerSort,
	copyId,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	BANNED_HARDWARE_FILTER_KEYS,
	BANNED_HARDWARE_KIND_OPTIONS,
	BANNED_HARDWARE_SORT_FIELDS,
	BANNED_HARDWARE_SORT_OPTIONS,
	bannedHardwareSearchSchema,
	bannedHardwareSource,
	FINGERPRINT_KIND_LABELS,
} from '#lib/features/admin/lib/lists/banned-hardware-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Fingerprint from '~icons/keyline-icons/fingerprint-pattern-two-tone';
import Undo from '~icons/keyline-icons/undo-two-tone';

const params = new SearchParams(bannedHardwareSearchSchema);
const controls = new AdminListControls(params, {
	sortOptions: BANNED_HARDWARE_SORT_OPTIONS,
	filterKeys: BANNED_HARDWARE_FILTER_KEYS,
	filterFields: () => [
		adminFilter({
			id: 'kind',
			label: 'Hardware',
			options: BANNED_HARDWARE_KIND_OPTIONS,
			values: params.current.kind,
			onChange: (kind) => void params.update({ kind }),
		}),
	],
});
const bansQuery = createInfiniteQuery(() => ({
	...bannedHardwareInfiniteQueryOptions({
		limit: CURSOR_PAGE_SIZE,
		query: params.current.q.trim() || undefined,
		kinds: params.current.kind,
		...adminServerSort(
			BANNED_HARDWARE_SORT_FIELDS,
			params.current.sort,
			params.current.dir
		),
	}),
	...cursorPages,
	placeholderData: keepPreviousData,
}));
const lift = createMutation(() => liftHardwareBanMutationOptions());

const bans = $derived(cursorPageItems(bansQuery.data));
const bansById = $derived(new Map(bans.map((ban) => [ban.id, ban])));

const column = resourceColumnHelper<BannedHardware>();
const columns = [
	column.accessor('valueDigest', {
		id: 'hardware',
		header: 'Hardware',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: FINGERPRINT_KIND_LABELS[row.original.kind],
				tile: { icon: Fingerprint },
				secondary: row.original.valueDigest,
			}),
	}),
	column.accessor('reason', {
		id: 'reason',
		header: 'Reason',
		meta: GROW_COLUMN,
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('bannedAt', {
		id: 'banned',
		header: 'Banned',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.accessor('reviewAt', {
		id: 'review',
		header: 'Review due',
		meta: { ...TIME_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];

function startLift(ban: BannedHardware): void {
	void confirm({
		title: 'Lift hardware ban',
		text: [
			'Machines with this ',
			{ text: FINGERPRINT_KIND_LABELS[ban.kind], bold: true },
			' can enroll again. Lift a ban only for an identifier collision or a reviewed appeal.',
		],
		confirmLabel: 'Lift ban',
		tone: ConfirmTone.Danger,
		action: () => lift.mutateAsync(ban.id),
	});
}

function banActions(ban: BannedHardware): ResourceRowAction[] {
	const source = bannedHardwareSource(ban);
	const machineId = ban.machineId;
	return [
		{ icon: Undo, label: 'Lift ban', onSelect: () => startLift(ban) },
		{
			icon: Copy,
			label: 'Copy machine ID',
			onSelect: () => machineId && copyId(machineId),
			visible: machineId !== null,
		},
		{
			icon: Copy,
			label: 'Copy source ID',
			onSelect: () => source && copyId(source),
			visible: source !== null,
		},
	];
}

function banRowActions(banId: string): ResourceRowAction[] {
	const ban = bansById.get(banId);
	return ban ? banActions(ban) : [];
}
</script>

{#snippet actionsCell(ban: BannedHardware)}
	<ResourceRowActions
		label={`${FINGERPRINT_KIND_LABELS[ban.kind]} ${ban.valueDigest} ban actions`}
		actions={banActions(ban)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No hardware is banned"
		resource="bans"
		search={controls.query}
		filterCount={controls.filterCount}
		filters={controls.filterTags}
		onClear={controls.clearSearchAndFilters}
	/>
{/snippet}

<AdminListPage
	title="Banned hardware"
	{controls}
	searchPlaceholder="Search banned hardware"
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : banRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Banned hardware"
			{columns}
			data={bans}
			getRowId={(ban) => ban.id}
			rowLabel={(ban) =>
				`${FINGERPRINT_KIND_LABELS[ban.kind]} ${ban.valueDigest}`}
			sort={controls.sort}
			sortConfig={controls.sortConfig}
			sortedByServer
			isLoading={bansQuery.isLoading}
			isFetching={bansQuery.isRefetching}
			errorMessage={adminTableError(bansQuery.error, 'banned hardware')}
			empty={emptyState}
			footer={countLabel(bans.length, 'ban', undefined, bansQuery.hasNextPage)}
			onRetry={() => void bansQuery.refetch()}
			rowContextMenu
			hasMore={bansQuery.hasNextPage}
			loadingMore={bansQuery.isFetchingNextPage}
			onLoadMore={() => void bansQuery.fetchNextPage()}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
