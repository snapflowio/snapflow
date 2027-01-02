<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import {
	type AdminHostVerification,
	HostVerificationStatus,
} from '@snapflow/api-client';
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';
import {
	createInfiniteQuery,
	createMutation,
	keepPreviousData,
} from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	decideHostVerificationMutationOptions,
	hostVerificationsInfiniteQueryOptions,
} from '#lib/api/admin/host-trust.ts';
import {
	CURSOR_PAGE_SIZE,
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	emptyCell,
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	GROW_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import { adminTableError } from '#lib/features/admin/lib/admin-load-error.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	adminServerSort,
	copyId,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	canRevokeHost,
	canVerifyHost,
	HOST_VERIFICATION_CLEARED_FILTERS,
	HOST_VERIFICATION_EMPTY_MESSAGES,
	HOST_VERIFICATION_FILTER_KEYS,
	HOST_VERIFICATION_SORT_FIELDS,
	HOST_VERIFICATION_SORT_OPTIONS,
	HOST_VERIFICATION_STATUS_OPTIONS,
	hostVerificationStatusFilterValues,
	hostVerificationStatusFromFilter,
	hostVerificationStatusQuery,
	hostVerificationsSearchSchema,
} from '#lib/features/admin/lib/lists/host-verifications-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import {
	HOST_VERIFICATION_KIND_LABELS,
	HOST_VERIFICATION_STATUS_LABELS,
} from '#lib/features/listings/lib/host-verification.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { countLabel, formatDateTime } from '#lib/utils/format.ts';
import BadgeCheck from '~icons/keyline-icons/badge-check-two-tone';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Store from '~icons/keyline-icons/store-two-tone';

const params = new SearchParams(hostVerificationsSearchSchema);
const controls = new AdminListControls(params, {
	sortOptions: HOST_VERIFICATION_SORT_OPTIONS,
	filterKeys: HOST_VERIFICATION_FILTER_KEYS,
	clearedFilterValues: HOST_VERIFICATION_CLEARED_FILTERS,
	filterFields: () => [
		adminFilter({
			id: 'status',
			label: 'Status',
			options: HOST_VERIFICATION_STATUS_OPTIONS,
			values: hostVerificationStatusFilterValues(params.current.status),
			onChange: (values) =>
				void params.update({
					status: hostVerificationStatusFromFilter(values),
				}),
		}),
	],
});
const hostsQuery = createInfiniteQuery(() => ({
	...hostVerificationsInfiniteQueryOptions({
		limit: CURSOR_PAGE_SIZE,
		status: hostVerificationStatusQuery(params.current.status),
		query: params.current.q.trim() || undefined,
		...adminServerSort(
			HOST_VERIFICATION_SORT_FIELDS,
			params.current.sort,
			params.current.dir
		),
	}),
	...cursorPages,
	placeholderData: keepPreviousData,
}));
const decide = createMutation(() => decideHostVerificationMutationOptions());

const hosts = $derived(cursorPageItems(hostsQuery.data));
const hostsById = $derived(
	new Map(hosts.map((host) => [host.organizationId, host]))
);
const panel = new OpenRowParam(
	() => hosts,
	(host) => host.organizationId
);

const column = resourceColumnHelper<AdminHostVerification>();
const columns = [
	column.accessor('hostName', {
		id: 'host',
		header: 'Host',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.hostName,
				tile: { icon: Store },
				secondary: row.original.organizationId,
			}),
	}),
	column.accessor((host) => host.kind ?? '', {
		id: 'kind',
		header: 'Kind',
		meta: GROW_COLUMN,
		cell: ({ row }) =>
			row.original.kind
				? resourceTextCell({
						label: HOST_VERIFICATION_KIND_LABELS[row.original.kind],
					})
				: emptyCell(),
	}),
	column.accessor('status', {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.accessor((host) => host.requestedAt ?? '', {
		id: 'requested',
		header: 'Requested',
		meta: TIME_COLUMN,
		cell: ({ row }) => timestampCell(row.original.requestedAt),
	}),
	column.accessor((host) => host.expiresAt ?? '', {
		id: 'expires',
		header: 'Expires',
		meta: { ...TIME_COLUMN, visibleFrom: 'xl' },
		cell: ({ row }) => timestampCell(row.original.expiresAt),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions' },
		cell: ({ row }) => renderSnippet(actionsCell, row.original),
	}),
];

function startDecision(
	host: AdminHostVerification,
	status:
		| typeof HostVerificationStatus.Verified
		| typeof HostVerificationStatus.Revoked
): void {
	const verifying = status === HostVerificationStatus.Verified;
	void modals.open(AdminReasonModal, {
		title: verifying ? 'Verify host' : 'Revoke verification',
		description: verifying
			? `${host.hostName} gets the Verified badge for a year. Record what the review checked, never identity documents. The host sees this text.`
			: `${host.hostName} loses the Verified badge and drops out of verified-only placement. The host sees the reason.`,
		confirmLabel: verifying ? 'Verify host' : 'Revoke verification',
		destructive: !verifying,
		maxLength: HOST_PROFILE_LIMITS.VERIFICATION_NOTE_MAX_LENGTH,
		onSubmit: (note: string) =>
			decide.mutateAsync({
				organizationId: host.organizationId,
				decision: { status, note, hostName: host.hostName },
			}),
	});
}

function hostActions(host: AdminHostVerification): ResourceRowAction[] {
	return [
		{
			icon: BadgeCheck,
			label: 'Verify',
			onSelect: () => startDecision(host, HostVerificationStatus.Verified),
			visible: canVerifyHost(host),
		},
		{
			icon: Ban,
			label: 'Revoke',
			onSelect: () => startDecision(host, HostVerificationStatus.Revoked),
			visible: canRevokeHost(host),
		},
		{
			icon: Copy,
			label: 'Copy organization ID',
			onSelect: () => copyId(host.organizationId),
		},
	];
}

function hostRowActions(organizationId: string): ResourceRowAction[] {
	const host = hostsById.get(organizationId);
	return host ? hostActions(host) : [];
}
</script>

{#snippet statusCell(host: AdminHostVerification)}
	<ResourceStateBadge
		state={host.status}
		label={HOST_VERIFICATION_STATUS_LABELS[host.status]}
	/>
{/snippet}

{#snippet actionsCell(host: AdminHostVerification)}
	<ResourceRowActions
		label={`${host.hostName} actions`}
		actions={hostActions(host)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message={HOST_VERIFICATION_EMPTY_MESSAGES[params.current.status]}
		resource="hosts"
		search={controls.query}
		filterCount={controls.filterCount}
		filters={controls.filterTags}
		onClear={controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={panel.row !== null}
		title={panel.row?.hostName ?? 'Host'}
		resourceId={panel.row?.organizationId}
		resourceIdLabel="Copy organization ID"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#if panel.row}
			{const host = $derived(panel.row)}
			<PanelSection title="Verification">
				<KeyValueList framed={false}>
					<KeyValueRow label="Status">
						<ResourceStateBadge
							state={host.status}
							label={HOST_VERIFICATION_STATUS_LABELS[host.status]}
						/>
					</KeyValueRow>
					{#if host.kind}
						<KeyValueRow
							label="Kind"
							value={HOST_VERIFICATION_KIND_LABELS[host.kind]}
						/>
					{/if}
					{#if host.requestedAt}
						<KeyValueRow
							label="Requested"
							value={formatDateTime(host.requestedAt)}
						/>
					{/if}
					{#if host.verifiedAt}
						<KeyValueRow
							label="Verified"
							value={formatDateTime(host.verifiedAt)}
						/>
					{/if}
					{#if host.expiresAt}
						<KeyValueRow
							label="Expires"
							value={formatDateTime(host.expiresAt)}
						/>
					{/if}
					{#if host.verifiedBy}
						<KeyValueRow
							label="Decided by"
							value={host.verifiedBy}
							mono
							copy={host.verifiedBy}
						/>
					{/if}
					{#if host.note}
						<KeyValueRow label="Note" value={host.note} />
					{/if}
				</KeyValueList>
			</PanelSection>
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="Host verification"
	{controls}
	searchPlaceholder="Search hosts"
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : hostRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Host verifications"
			{columns}
			data={hosts}
			getRowId={(host) => host.organizationId}
			rowLabel={(host) => host.hostName}
			sort={controls.sort}
			sortConfig={controls.sortConfig}
			sortedByServer
			selectedRowId={panel.openId}
			isLoading={hostsQuery.isLoading}
			isFetching={hostsQuery.isRefetching}
			errorMessage={adminTableError(hostsQuery.error, 'hosts')}
			empty={emptyState}
			footer={countLabel(
				hosts.length,
				'host',
				undefined,
				hostsQuery.hasNextPage
			)}
			onRetry={() => void hostsQuery.refetch()}
			onRowClick={panel.open}
			rowContextMenu
			hasMore={hostsQuery.hasNextPage}
			loadingMore={hostsQuery.isFetchingNextPage}
			onLoadMore={() => void hostsQuery.fetchNextPage()}
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
