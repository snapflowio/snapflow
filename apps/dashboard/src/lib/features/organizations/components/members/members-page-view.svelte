<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ResourceListPage from '#lib/components/resource/resource-list-page.svelte';
import MembersTable from '#lib/features/organizations/components/members/members-table.svelte';
import OrganizationInvitationsTable from '#lib/features/organizations/components/members/organization-invitations-table.svelte';
import { MembersPage } from '#lib/features/organizations/state/members-page.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

const page = new MembersPage();
const showsInvitations = $derived(
	page.membersQuery.data !== undefined && page.visibleInvitations.length > 0
);
</script>

<ResourceListPage
	title="Members"
	search={{
		value: page.search.value,
		onChange: (value) => (page.search.value = value),
		placeholder: 'Search members',
	}}
	actions={[
		{
			id: 'roles',
			label: 'Roles',
			href: resolvePath(Path.MEMBER_ROLES),
			visible: page.canReadRoles,
		},
	]}
	create={page.create}
>
	<div class="grid shrink-0 grid-cols-1 gap-4">
		{#if showsInvitations}
			<OrganizationInvitationsTable {page} />
		{/if}
		{#if !showsInvitations || page.visibleMembers.length > 0}
			<MembersTable {page} />
		{/if}
	</div>
</ResourceListPage>
