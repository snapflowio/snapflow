<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { parseOrganizationRoles } from '@snapflow/organization-access';
import {
	INVITATION_RESPONSE,
	type InvitationAnswer,
	type UserInvitation,
} from '#lib/api/organizations/invitations.ts';
import { TIME_COLUMN } from '#lib/components/resource/table/resource-columns.ts';

const COLUMN_WIDTH = { answer: 188 } as const;
</script>

<script lang="ts">
import { renderSnippet } from '@tanstack/svelte-table';
import { watch } from 'runed';
import { tick } from 'svelte';
import { focusMainContent } from '#lib/components/layouts/main-content.ts';
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import ResourceRecordTable from '#lib/components/resource/resource-record-table.svelte';
import { resourceNameCell } from '#lib/components/resource/table/resource-cells.ts';
import {
	type ResourceColumnDefs,
	resourceColumnHelper,
} from '#lib/components/resource/table/resource-table-model.ts';
import { timestampCell } from '#lib/components/resource/table/rich-cells.ts';
import Chip, { type ChipVariant } from '#lib/components/ui/chip/chip.svelte';
import { UserInvitations } from '#lib/features/organizations/state/user-invitations.svelte.ts';
import { formatOrganizationRoles } from '#lib/utils/organization-roles.ts';
import { pluralize } from '#lib/utils/text.ts';
import Mail from '~icons/keyline-icons/mail-two-tone';

const page = new UserInvitations();
const answering = $derived(
	page.respondMutation.isPending
		? (page.respondMutation.variables ?? null)
		: null
);

watch(
	() => page.invitations.length,
	(count, previous) => {
		if (previous === undefined || count >= previous) return;
		void tick().then(() => {
			if (document.activeElement === document.body) focusMainContent();
		});
	}
);

const column = resourceColumnHelper<UserInvitation>();
const columns: ResourceColumnDefs<UserInvitation> = [
	column.accessor('organizationName', {
		header: 'Organization',
		cell: ({ row }) =>
			resourceNameCell({
				name: row.original.organizationName,
				avatar: true,
				secondary: formatOrganizationRoles(
					parseOrganizationRoles(row.original.role)
				),
			}),
	}),
	column.accessor('createdAt', {
		header: 'Invited',
		meta: { ...TIME_COLUMN, visibleFrom: 'md' },
		cell: ({ getValue }) => timestampCell(getValue()),
	}),
	column.display({
		id: 'actions',
		header: 'Actions',
		meta: { variant: 'actions', width: COLUMN_WIDTH.answer },
		cell: ({ row }) => renderSnippet(answerCell, row.original),
	}),
];
</script>

{#snippet answerChip(
	answer: InvitationAnswer,
	label: string,
	organizationName: string,
	variant: ChipVariant
)}
	<Chip
		{variant}
		size="compact"
		loading={answering?.invitationId === answer.invitationId &&
			answering.response === answer.response}
		disabled={page.respondMutation.isPending}
		aria-label={`${label} the invitation to ${organizationName}`}
		onclick={() => page.answer(answer)}
	>
		{label}
	</Chip>
{/snippet}

{#snippet answerCell({ id: invitationId, organizationName }: UserInvitation)}
	{@render answerChip(
		{ invitationId, response: INVITATION_RESPONSE.REJECT },
		'Decline',
		organizationName,
		'secondary'
	)}
	{@render answerChip(
		{ invitationId, response: INVITATION_RESPONSE.ACCEPT },
		'Accept',
		organizationName,
		invitationId === page.invitations[0]?.id ? 'primary' : 'secondary'
	)}
{/snippet}

<ResourceListPage title="Invitations">
	<ResourceRecordTable
		resource="invitations"
		query={page.invitationsQuery}
		{columns}
		records={page.invitations}
		recordName={({ organizationName }) => organizationName}
		footer={pluralize(page.invitations.length, 'pending invitation')}
		empty={{
			icon: Mail,
			message: 'No pending invitations',
			description: 'Invitations to join an organization show up here.',
		}}
	/>
</ResourceListPage>
