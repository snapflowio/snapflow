<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { OrganizationMember } from '#lib/api/organizations/members.ts';

interface MemberProjectAccessModalProps {
	member: OrganizationMember;
}

const UNRESTRICTED_MESSAGE =
	'Unrestricted, owners and admins see every project';
const SEARCH_PLACEHOLDER = 'Search projects';
</script>

<script lang="ts">
import Search from '@lucide/svelte/icons/search';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import Folder from '#lib/components/icons/folder.svelte';
import IdentityTile from '#lib/components/ui/avatar/identity-tile.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import MemberProjectAccessProject from '#lib/features/organizations/components/members/member-project-access-project.svelte';
import { MemberProjectAccess } from '#lib/features/organizations/state/member-project-access.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

let { member }: MemberProjectAccessModalProps = $props();

const modal = useModal();
const access = new MemberProjectAccess(() => member);
const pending = $derived(access.saveMutation.isPending);
const email = $derived(member.user.email);
const name = $derived(member.user.name || email);

modal.guard({ pending: () => pending, dirty: () => access.dirty });

function submit(event: SubmitEvent): void {
	event.preventDefault();
	if (pending || !access.canSave) return;
	access.save(() => modal.settle());
}
</script>

<ModalHeader>Project access</ModalHeader>
<form class="contents" onsubmit={submit}>
	<ModalBody>
		<div class="flex min-w-0 items-center gap-2">
			<IdentityTile {name} size="sm" />
			<span class="truncate text-(--text-primary) text-sm">{email}</span>
		</div>
		{#if access.unavailableQuery}
			<QueryFeedbackState
				query={access.unavailableQuery}
				loadingMessage="Loading project access"
				errorMessage="Project access could not be loaded"
			/>
		{:else if access.unrestricted}
			<Notice title={UNRESTRICTED_MESSAGE} />
		{:else if access.projects.length === 0}
			<EmptyState
				size="sm"
				icon={Folder}
				title="No projects yet"
				description="Projects you create show up here."
			/>
		{:else}
			<div class="flex flex-wrap items-center gap-2">
				<ChipInput
					icon={Search}
					bind:value={access.search}
					placeholder={SEARCH_PLACEHOLDER}
					aria-label={SEARCH_PLACEHOLDER}
					clearable
					class="min-w-0 flex-[1_1_12rem]"
				/>
				<Chip
					variant="secondary"
					size="compact"
					disabled={access.visibleProjects.length === 0}
					onclick={access.toggleExpandAll}
				>
					{access.allExpanded ? 'Collapse all' : 'Expand all'}
				</Chip>
				<span
					role="status"
					class="ml-auto text-(--text-muted) text-sm tabular-nums"
				>
					{pluralize(access.selectedCount, 'project')}
					selected
				</span>
			</div>
			{#if access.visibleProjects.length === 0}
				<EmptyState
					size="sm"
					icon={Search}
					title="No projects match your search"
				/>
			{:else}
				<ul
					aria-label="Projects"
					class="divide-y divide-border overflow-hidden rounded-xl border border-border"
				>
					{#each access.visibleProjects as project (project.id)}
						<MemberProjectAccessProject {access} {project} disabled={pending} />
					{/each}
				</ul>
			{/if}
		{/if}
	</ModalBody>
	<ModalFooter>
		{#snippet primary()}
			<Chip
				loading={pending}
				type="submit"
				variant="primary"
				disabled={!access.canSave}
			>
				Save access
			</Chip>
		{/snippet}
	</ModalFooter>
</form>
