<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import { splitMemberRoles } from '#lib/api/organizations/member-roles.ts';
import type { OrganizationMember } from '#lib/api/organizations/members.ts';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import { auditActorHref } from '#lib/features/audit/lib/audit-list.ts';
import MemberRow from '#lib/features/organizations/components/members/member-row.svelte';
import { MEMBER_COLUMN_META } from '#lib/features/organizations/lib/members-page.ts';
import type { MembersPage } from '#lib/features/organizations/state/members-page.svelte.ts';
import {
	formatOrganizationRoles,
	organizationRoleLabel,
} from '#lib/utils/organization-roles.ts';
import { pluralize } from '#lib/utils/text.ts';
import { goto } from '$app/navigation';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FolderLock from '~icons/keyline-icons/folder-lock-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import LogOut from '~icons/keyline-icons/log-out-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import UserMinus from '~icons/keyline-icons/user-minus-two-tone';
import Users from '~icons/keyline-icons/users-two-tone';

let { page }: { page: MembersPage } = $props();

const column = resourceColumnHelper<OrganizationMember>();
const columns: ResourceColumnDefs<OrganizationMember> = [
	column.display({
		id: 'user',
		header: 'User',
		meta: MEMBER_COLUMN_META.user,
		cell: ({ row }) => renderSnippet(userCell, row.original),
	}),
	column.display({
		id: 'role',
		header: 'Role',
		meta: MEMBER_COLUMN_META.role,
		cell: ({ row }) => renderSnippet(roleCell, row.original),
	}),
	column.display({
		id: 'joined',
		header: 'Joined',
		meta: MEMBER_COLUMN_META.joined,
		cell: ({ row }) => timestampCell(row.original.createdAt),
	}),
];

function memberName(member: OrganizationMember): string {
	return member.user.name || member.user.email;
}

function rowActions(member: OrganizationMember): ResourceRowAction[] {
	const self = member.userId === page.currentUserId;
	const roles = splitMemberRoles(member.role);
	const editable = page.editableMember(roles);
	return [
		{
			icon: Pen,
			label: 'Change role',
			visible: editable,
			onSelect: () => page.openEdit(member),
		},
		{
			icon: FolderLock,
			label: 'Project access',
			visible: page.managesProjectAccess(roles),
			onSelect: () => page.openAccess(member),
		},
		{
			icon: Copy,
			label: 'Copy email',
			onSelect: () => page.copyEmail(member.user.email),
		},
		{
			icon: History,
			label: 'View activity',
			visible: page.canViewAudit,
			onSelect: () => void goto(auditActorHref(member.userId)),
		},
		{
			icon: UserMinus,
			label: 'Remove from organization',
			destructive: true,
			visible: !self && editable && page.canRemove,
			onSelect: () => page.requestRemove(member),
		},
		{
			icon: LogOut,
			label: 'Leave organization',
			destructive: true,
			visible: self && !page.personal,
			onSelect: page.requestLeave,
		},
	];
}
</script>

{#snippet userCell(member: OrganizationMember)}
	<MemberRow
		name={memberName(member)}
		email={member.user.email}
		self={member.userId === page.currentUserId}
	/>
{/snippet}

{#snippet roleCell(member: OrganizationMember)}
	{const roles = $derived(splitMemberRoles(member.role))}
	<div class="flex min-w-0 flex-col">
		<span class="truncate text-(--text-primary) text-sm">
			{organizationRoleLabel(roles.baseRole)}
		</span>
		{#if roles.additionalRoles.length > 0}
			<span class="truncate text-(--text-muted) text-xs">
				{formatOrganizationRoles(roles.additionalRoles)}
			</span>
		{/if}
	</div>
{/snippet}

<ResourceRecordTable
	resource="members"
	query={page.membersQuery}
	{columns}
	records={page.visibleMembers}
	recordName={memberName}
	{rowActions}
	sortConfig={page.sortConfig}
	footer={pluralize(page.visibleMembers.length, 'member')}
	empty={{ icon: Users, message: 'No members yet' }}
	search={page.search.value}
	onClearSearch={() => (page.search.value = '')}
/>
