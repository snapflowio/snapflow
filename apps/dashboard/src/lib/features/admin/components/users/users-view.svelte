<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const USER_PANEL_TITLE = 'User';
const SKELETON_ROWS = 6;
</script>

<script lang="ts">
import type { AdminUser } from '@snapflow/api-client';
import { renderSnippet } from '@tanstack/svelte-table';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import type { HeaderAction } from '#lib/components/page/header-actions.ts';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import ResourceListEmpty from '#lib/components/resource/resource-list-empty.svelte';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceRowContextMenu from '#lib/components/resource/resource-row-context-menu.svelte';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	LABEL_COLUMN,
	NAME_COLUMN,
	STATUS_COLUMN,
	TAG_COLUMN,
	TIME_COLUMN,
} from '#lib/components/resource/table/resource-columns.ts';
import ResourceDataTable from '#lib/components/resource/table/resource-data-table.svelte';
import { resourceColumnHelper } from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import AdminListPage from '#lib/features/admin/components/shared/admin-list-page.svelte';
import UserDetails from '#lib/features/admin/components/users/user-details.svelte';
import {
	adminLoadErrorMessage,
	adminTableError,
} from '#lib/features/admin/lib/admin-load-error.ts';
import {
	NEVER_LOGGED_IN_LABEL,
	OFFLINE_LABEL,
	ONLINE_LABEL,
	userStatusBadge,
} from '#lib/features/admin/lib/lists/users-list.ts';
import {
	isAdminUser,
	secondFactorLabel,
} from '#lib/features/admin/state/admin-user-actions.svelte.ts';
import { UsersList } from '#lib/features/admin/state/users-list.svelte.ts';
import { countLabel } from '#lib/utils/format.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import HatGlasses from '~icons/keyline-icons/hat-glasses-two-tone';

const list = new UsersList();
const waitlistPending = $derived(list.waitlistQuery.data?.pending ?? 0);
const waitlistActions = $derived<readonly HeaderAction[]>([
	{
		id: 'approve-waitlist',
		kind: 'primary',
		label: 'Approve waitlist',
		visible: waitlistPending > 0,
		onSelect: () => list.actions.openWaitlistApproval(waitlistPending),
	},
]);

const column = resourceColumnHelper<AdminUser>();
const columns = [
	column.accessor((user) => user.name || user.email, {
		id: 'name',
		header: 'User',
		meta: NAME_COLUMN,
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.name || row.original.email,
				avatar: true,
				secondary: row.original.name ? row.original.email : null,
			}),
	}),
	column.accessor('role', {
		id: 'role',
		header: 'Role',
		meta: { ...TAG_COLUMN, visibleFrom: 'lg' },
		cell: ({ row }) =>
			resourceTextCell({
				label: isAdminUser(row.original) ? 'Admin' : 'User',
			}),
	}),
	column.accessor((user) => userStatusBadge(user).label, {
		id: 'status',
		header: 'Status',
		meta: STATUS_COLUMN,
		cell: ({ row }) => renderSnippet(statusCell, row.original),
	}),
	column.display({
		id: 'presence',
		header: 'Presence',
		meta: { ...STATUS_COLUMN, visibleFrom: 'md' },
		cell: ({ row }) => renderSnippet(presenceCell, row.original),
	}),
	column.accessor(secondFactorLabel, {
		id: 'secondFactor',
		header: 'Second factor',
		meta: { ...LABEL_COLUMN, visibleFrom: 'xl' },
		cell: ({ getValue }) => resourceTextCell({ label: getValue() }),
	}),
	column.accessor('lastLoginAt', {
		id: 'lastLogin',
		header: 'Last login',
		meta: { ...TIME_COLUMN, visibleFrom: 'lg' },
		cell: ({ getValue }) => timestampCell(getValue(), NEVER_LOGGED_IN_LABEL),
	}),
	column.accessor('createdAt', {
		id: 'created',
		header: 'Joined',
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

<svelte:head>
	<title>
		{list.openUser
			? `${list.openUser.name || list.openUser.email} · Snapflow`
			: 'Users · Snapflow'}
	</title>
</svelte:head>

{#snippet statusCell(user: AdminUser)}
	{const status = $derived(userStatusBadge(user))}
	<Badge size="sm" variant={status.variant}>{status.label}</Badge>
{/snippet}

{#snippet presenceCell(user: AdminUser)}
	{const online = $derived(list.isOnline(user))}
	{#if online}
		<Badge size="sm" variant="success" dot>{ONLINE_LABEL}</Badge>
	{:else if online === false}
		<span class="text-(--text-muted)">{OFFLINE_LABEL}</span>
	{/if}
{/snippet}

{#snippet headerControls()}
	{#if list.onlineCount !== null}
		<Badge size="sm" variant="success" dot>{list.onlineCount} online</Badge>
	{/if}
	{#if waitlistPending > 0}
		<Chip variant="secondary" size="compact" onclick={list.showWaitlist}>
			{countLabel(waitlistPending, 'person', 'people')}
			waiting
		</Chip>
	{:else if list.waitlistQuery.isLoadingError}
		<Chip
			variant="destructive-secondary"
			size="compact"
			aria-busy={list.waitlistQuery.isFetching}
			disabled={list.waitlistQuery.isFetching}
			onclick={() => void list.waitlistQuery.refetch()}
		>
			Couldn't load the waitlist · Retry
		</Chip>
	{/if}
{/snippet}

{#snippet actionsCell(user: AdminUser)}
	<ResourceRowActions
		label={`${user.email} actions`}
		actions={list.actions.rowActions(user)}
	/>
{/snippet}

{#snippet emptyState()}
	<ResourceListEmpty
		message="No users yet"
		resource="users"
		search={list.controls.query}
		filterCount={list.controls.filterCount}
		filters={list.controls.filterTags}
		onClear={list.controls.clearSearchAndFilters}
	/>
{/snippet}

{#snippet panelActions()}
	{#if list.openUser && !list.actions.isSelf(list.openUser)}
		{const user = $derived(list.openUser)}
		<IconButton
			variant="ghost"
			label="Impersonate"
			icon={HatGlasses}
			disabled={list.actions.impersonatingId !== null}
			onclick={() => list.actions.startImpersonation(user)}
		/>
		<IconButton
			variant="ghost"
			label="Delete user"
			icon={Bin2}
			onclick={() => list.actions.open('remove', user)}
		/>
	{/if}
{/snippet}

{#snippet detailsPanel()}
	<ResourceDetailsPanel
		open={list.panel.openId !== null}
		title={list.openUser
			? list.openUser.name || list.openUser.email
			: USER_PANEL_TITLE}
		resourceId={list.openUser?.id}
		resourceIdLabel="Copy user ID"
		onClose={list.panel.close}
		onPrevious={list.panel.previous}
		onNext={list.panel.next}
		actions={panelActions}
	>
		{#if list.openUser}
			<UserDetails
				user={list.openUser}
				online={list.isOnline(list.openUser)}
				actions={list.actions}
			/>
		{:else if list.userQuery.isError}
			{#if isNotFoundError(list.userQuery.error)}
				<FeedbackState variant="inline" message="User not found" />
			{:else}
				<FeedbackState
					tone="error"
					variant="inline"
					message={adminLoadErrorMessage(list.userQuery.error, 'this user')}
					retrying={list.userQuery.isFetching}
					onRetry={() => void list.userQuery.refetch()}
				/>
			{/if}
		{:else if list.panel.openId !== null}
			<Skeleton class="mt-5 h-7" repeat={SKELETON_ROWS} fade />
		{/if}
	</ResourceDetailsPanel>
{/snippet}

<AdminListPage
	title="Users"
	controls={list.controls}
	searchPlaceholder="Search users"
	trailing={headerControls}
	actions={waitlistActions}
>
	<ResourceRowContextMenu
		actionsFor={(rowId) => (rowId === null ? [] : list.userRowActions(rowId))}
	>
		<ResourceDataTable
			caption="Users"
			{columns}
			data={list.users}
			getRowId={(user) => user.id}
			rowLabel={(user) => user.email}
			sort={list.controls.sort}
			sortConfig={list.controls.sortConfig}
			sortedByServer
			selectedRowId={list.panel.openId}
			isLoading={list.usersQuery.isLoading}
			isFetching={list.usersQuery.isRefetching}
			errorMessage={adminTableError(list.usersQuery.error, 'users')}
			empty={emptyState}
			footer={countLabel(
				list.users.length,
				'user',
				undefined,
				list.usersQuery.hasNextPage
			)}
			onRetry={() => void list.usersQuery.refetch()}
			onRowClick={list.panel.open}
			rowContextMenu
			hasMore={list.usersQuery.hasNextPage}
			loadingMore={list.usersQuery.isFetchingNextPage}
			onLoadMore={() => void list.usersQuery.fetchNextPage()}
			overlay={detailsPanel}
		/>
	</ResourceRowContextMenu>
</AdminListPage>
