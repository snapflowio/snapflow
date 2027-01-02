<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { OrganizationInvitation } from '#lib/api/organizations/invitations.ts';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import {
	resourceNameCell,
	resourceTextCell,
} from '#lib/components/resource/table/resource-cells.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import {
	invitationRoleLabel,
	MEMBER_COLUMN_META,
} from '#lib/features/organizations/lib/members-page.ts';
import type { MembersPage } from '#lib/features/organizations/state/members-page.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';
import Ban from '~icons/keyline-icons/ban-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Mail from '~icons/keyline-icons/mail-two-tone';
import Send from '~icons/keyline-icons/send-two-tone';

let { page }: { page: MembersPage } = $props();

const column = resourceColumnHelper<OrganizationInvitation>();
const columns: ResourceColumnDefs<OrganizationInvitation> = [
	column.accessor('email', {
		header: 'Pending invitation',
		meta: MEMBER_COLUMN_META.user,
		cell: ({ getValue }) =>
			resourceNameCell({ name: getValue(), tile: { icon: Mail } }),
	}),
	column.accessor('role', {
		header: 'Role',
		meta: MEMBER_COLUMN_META.role,
		cell: ({ row }) =>
			resourceTextCell({ label: invitationRoleLabel(row.original) }),
	}),
	column.accessor('createdAt', {
		header: 'Invited',
		meta: MEMBER_COLUMN_META.joined,
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
];

function rowActions(invitation: OrganizationInvitation): ResourceRowAction[] {
	return [
		{
			icon: Send,
			label: 'Resend',
			visible: page.canInvite,
			disabled:
				page.resendMutation.isPending &&
				page.resendMutation.variables?.id === invitation.id,
			onSelect: () => page.resendInvitation(invitation),
		},
		{
			icon: Copy,
			label: 'Copy email',
			onSelect: () => page.copyEmail(invitation.email),
		},
		{
			icon: Ban,
			label: 'Revoke',
			destructive: true,
			visible: page.canCancel,
			onSelect: () => page.requestRevoke(invitation),
		},
	];
}
</script>

<ResourceRecordTable
	resource="pending invitations"
	query={page.invitationsQuery}
	{columns}
	records={page.visibleInvitations}
	recordName={({ email }) => email}
	{rowActions}
	footer={pluralize(page.visibleInvitations.length, 'pending invitation')}
	empty={{ icon: Mail, message: 'No pending invitations' }}
/>
