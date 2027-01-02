<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { SettlementAlert } from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import {
	createInfiniteQuery,
	createMutation,
	keepPreviousData,
} from '@tanstack/svelte-query';
import { renderSnippet } from '@tanstack/svelte-table';
import {
	acknowledgeAlertMutationOptions,
	adminAlertsInfiniteQueryOptions,
} from '#lib/api/admin/settlement.ts';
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
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	COUNT_COLUMN,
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
import { copyId } from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	ALERT_BADGE_STATE,
	ALERT_CLEARED_FILTERS,
	ALERT_EMPTY_MESSAGE,
	ALERT_FILTER_KEYS,
	ALERT_KIND_LABEL,
	ALERT_KIND_OPTIONS,
	ALERT_STATE_LABEL,
	ALERT_STATE_OPTIONS,
	alertAcknowledgeable,
	alertStateFromFilter,
	alertStateQuery,
	alertsSearchSchema,
} from '#lib/features/admin/lib/lists/alerts-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { countLabel, formatCount, formatDateTime } from '#lib/utils/format.ts';
import BellRing from '~icons/keyline-icons/bell-ring-two-tone';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';

const params = new SearchParams(alertsSearchSchema);
const stateQuery = $derived(alertStateQuery(params.current.state));
const controls = new AdminListControls(params, {
	sortOptions: [],
	filterKeys: ALERT_FILTER_KEYS,
	clearedFilterValues: ALERT_CLEARED_FILTERS,
	filterFields: () => [
		adminFilter({
			id: 'state',
			label: 'Status',
			options: ALERT_STATE_OPTIONS,
			values: stateQuery ? [stateQuery] : [],
			onChange: (values) =>
				void params.update({ state: alertStateFromFilter(values) }),
		}),
		adminFilter({
			id: 'kind',
			label: 'Alert',
			options: ALERT_KIND_OPTIONS,
			values: params.current.kind ? [params.current.kind] : [],
			onChange: (values) => void params.update({ kind: values.at(-1) }),
		}),
	],
});
const alertsQuery = createInfiniteQuery(() => ({
	...adminAlertsInfiniteQueryOptions({
		limit: CURSOR_PAGE_SIZE,
		state: stateQuery,
		kind: params.current.kind,
	}),
	...cursorPages,
	placeholderData: keepPreviousData,
}));
const acknowledge = createMutation(() => acknowledgeAlertMutationOptions());

const alerts = $derived(cursorPageItems(alertsQuery.data));
const alertsById = $derived(new Map(alerts.map((alert) => [alert.id, alert])));
const panel = new OpenRowParam(
	() => alerts,
	(alert) => alert.id
);

const column = resourceColumnHelper<SettlementAlert>();
const columns = [
	column.accessor('kind', {
		id: 'alert',
		header: 'Alert',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: ALERT_KIND_LABEL[row.original.kind],
				tile: { icon: BellRing },
				secondary: row.original.subject || undefined,
			}),
	}),
	column.accessor('message', {
		id: 'message',
		header: 'Message',
		meta: { ...GROW_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('state', {
		id: 'state',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(stateCell, row.original),
	}),
	column.accessor('occurrences', {
		id: 'occurrences',
		header: 'Times found',
		meta: { ...COUNT_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) =>
			resourceTextCell({ label: formatCount(getValue()) }),
	}),
	column.accessor('raisedAt', {
		id: 'raised',
		header: 'Raised',
		meta: TIME_COLUMN,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.accessor('lastRaisedAt', {
		id: 'lastRaised',
		header: 'Last found',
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

function startAcknowledge(alert: SettlementAlert): void {
	void modals.open(AdminReasonModal, {
		title: 'Acknowledge alert',
		description: `${ALERT_KIND_LABEL[alert.kind]} stops paging. If the problem is still there, the next check opens a new alert.`,
		label: 'What was done',
		placeholder: 'Kept with the alert',
		confirmLabel: 'Acknowledge alert',
		maxLength: ADMIN_NOTE_MAX_LENGTH,
		onSubmit: (note: string) =>
			acknowledge.mutateAsync({ alertId: alert.id, body: { note } }),
	});
}

function alertActions(alert: SettlementAlert): ResourceRowAction[] {
	return [
		{
			icon: Check,
			label: 'Acknowledge',
			onSelect: () => startAcknowledge(alert),
			visible: alertAcknowledgeable(alert),
		},
		{
			icon: Copy,
			label: 'Copy subject',
			onSelect: () => copyId(alert.subject),
			visible: alert.subject !== '',
		},
	];
}

function alertName(alert: SettlementAlert): string {
	const kind = ALERT_KIND_LABEL[alert.kind];
	return alert.subject ? `${kind} ${alert.subject}` : kind;
}

function alertRowActions(alertId: string): ResourceRowAction[] {
	const alert = alertsById.get(alertId);
	return alert ? alertActions(alert) : [];
}
</script>

{#snippet stateCell(alert: SettlementAlert)}
	<ResourceStateBadge
		state={ALERT_BADGE_STATE[alert.state]}
		label={ALERT_STATE_LABEL[alert.state]}
	/>
{/snippet}

{#snippet actionsCell(alert: SettlementAlert)}
	<ResourceRowActions
		label={`${alertName(alert)} actions`}
		actions={alertActions(alert)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message={ALERT_EMPTY_MESSAGE[params.current.state]}
		resource="alerts"
		filterCount={controls.filterCount}
		filters={controls.filterTags}
		onClear={controls.clearFilters}
	/>
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={panel.row !== null}
		title={panel.row ? ALERT_KIND_LABEL[panel.row.kind] : 'Alert'}
		resourceId={panel.row?.id}
		resourceIdLabel="Copy alert ID"
		onClose={panel.close}
		onPrevious={panel.previous}
		onNext={panel.next}
	>
		{#if panel.row}
			{const alert = $derived(panel.row)}
			<PanelSection title="Alert">
				<KeyValueList framed={false}>
					<KeyValueRow label="Status">
						<ResourceStateBadge
							state={ALERT_BADGE_STATE[alert.state]}
							label={ALERT_STATE_LABEL[alert.state]}
						/>
					</KeyValueRow>
					<KeyValueRow label="Message" value={alert.message} />
					{#if alert.subject}
						<KeyValueRow
							label="Subject"
							value={alert.subject}
							mono
							copy={alert.subject}
						/>
					{/if}
					<KeyValueRow label="Raised" value={formatDateTime(alert.raisedAt)} />
					<KeyValueRow
						label="Last found"
						value={formatDateTime(alert.lastRaisedAt)}
					/>
					<KeyValueRow
						label="Times found"
						value={formatCount(alert.occurrences)}
					/>
					{#if alert.clearedAt}
						<KeyValueRow
							label="Cleared"
							value={formatDateTime(alert.clearedAt)}
						/>
					{/if}
					{#if alert.acknowledgedAt}
						<KeyValueRow
							label="Acknowledged"
							value={formatDateTime(alert.acknowledgedAt)}
						/>
						<KeyValueRow
							label="Acknowledged by"
							value={alert.acknowledgedByUserId}
							empty="Account no longer exists"
							mono
							copy={alert.acknowledgedByUserId}
						/>
						<KeyValueRow
							label="What was done"
							value={alert.acknowledgementNote}
						/>
					{/if}
				</KeyValueList>
			</PanelSection>
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage title="Alerts" {controls}>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : alertRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Alerts for staff"
			{columns}
			data={alerts}
			getRowId={(alert) => alert.id}
			rowLabel={alertName}
			selectedRowId={panel.openId}
			isLoading={alertsQuery.isLoading}
			isFetching={alertsQuery.isRefetching}
			errorMessage={adminTableError(alertsQuery.error, 'alerts')}
			empty={emptyState}
			footer={countLabel(
				alerts.length,
				'alert',
				undefined,
				alertsQuery.hasNextPage
			)}
			onRetry={() => void alertsQuery.refetch()}
			onRowClick={panel.open}
			rowContextMenu
			hasMore={alertsQuery.hasNextPage}
			loadingMore={alertsQuery.isFetchingNextPage}
			onLoadMore={() => void alertsQuery.fetchNextPage()}
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
