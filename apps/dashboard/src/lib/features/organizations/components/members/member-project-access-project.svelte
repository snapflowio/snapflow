<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ProjectSummary } from '@snapflow/api-client';
import type { MemberProjectAccess } from '#lib/features/organizations/state/member-project-access.svelte.ts';

interface MemberProjectAccessProjectProps {
	access: MemberProjectAccess;
	project: ProjectSummary;
	disabled: boolean;
}

const NO_ACCESS_LABEL = 'No access';
const ALL_ENVIRONMENTS_LABEL = 'All environments';
const SELECTED_SERVICES_LABEL = 'Selected services';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { projectQueryOptions } from '#lib/api/projects.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import IconTile from '#lib/components/ui/avatar/icon-tile.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Checkbox from '#lib/components/ui/checkbox/checkbox.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import MemberProjectAccessEnvironment from '#lib/features/organizations/components/members/member-project-access-environment.svelte';
import {
	GrantState,
	grantedEnvironmentCount,
	projectGrantState,
} from '#lib/features/organizations/lib/member-project-access.ts';
import { pluralize } from '#lib/utils/text.ts';
import ChevronDown from '~icons/keyline-icons/chevron-down-two-tone';
import ChevronRight from '~icons/keyline-icons/chevron-right-two-tone';
import Folder from '~icons/keyline-icons/folder-two-tone';

let { access, project, disabled }: MemberProjectAccessProjectProps = $props();

const expanded = $derived(access.expanded.has(project.id));
const projectQuery = createQuery(() => ({
	...projectQueryOptions(project.id),
	enabled: expanded,
}));
const grant = $derived(access.grantOf(project.id));
const state = $derived(projectGrantState(grant));
const caption = $derived.by(() => {
	if (state === GrantState.None) return NO_ACCESS_LABEL;
	if (state === GrantState.Full) return ALL_ENVIRONMENTS_LABEL;
	if (grant?.environmentIds === null) return SELECTED_SERVICES_LABEL;
	return `${grantedEnvironmentCount(grant, project.environmentCount)} of ${pluralize(project.environmentCount, 'environment')}`;
});
const checkboxId = $props.id();
</script>

<li>
	<div class="flex min-h-11 items-center gap-2 px-3 py-1.5">
		<IconButton
			variant="ghost"
			label={`${project.name} environments`}
			icon={expanded ? ChevronDown : ChevronRight}
			tooltip={false}
			aria-expanded={expanded}
			onclick={() => access.toggleExpanded(project.id)}
		/>
		<Checkbox
			id={checkboxId}
			checked={access.checkboxState(state)}
			{disabled}
			onCheckedChange={(on) => access.setProject(project.id, on)}
		/>
		<IconTile icon={Folder} size="sm" />
		<label for={checkboxId} class="flex min-w-0 flex-1 items-center gap-2">
			<span class="truncate text-(--text-primary) text-sm">{project.name}</span>
			<span class="truncate text-(--text-muted) text-xs">{caption}</span>
		</label>
		{#if state === GrantState.Full}
			<Badge size="sm">All</Badge>
		{/if}
	</div>
	{#if expanded}
		<QueryView
			query={projectQuery}
			class="border-border border-t py-2 pr-3 pl-11"
			refreshClass="border-border border-t py-2 pr-3 pl-11"
			errorMessage="Couldn't load the environments"
			loadingMessage="Loading environments"
		>
			{#snippet children({ environments })}
				{#each environments as environment (environment.id)}
					<MemberProjectAccessEnvironment {access} {environment} {disabled} />
				{:else}
					<p
						class="border-border border-t py-2 pr-3 pl-11 text-(--text-muted) text-xs"
					>
						No environments found
					</p>
				{/each}
			{/snippet}
		</QueryView>
	{/if}
</li>
