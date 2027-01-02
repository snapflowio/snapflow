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
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';

interface ProjectCardProps {
	project: ProjectSummary;
	actions: readonly ResourceRowAction[];
}
</script>

<script lang="ts">
import ResourceCard from '#lib/components/resource/resource-card.svelte';
import { projectHref } from '#lib/features/environments/lib/environment-routes.ts';
import { workloadCountsLabel } from '#lib/features/environments/lib/workload-counts.ts';
import TagBadge from '#lib/features/tags/components/tag-badge.svelte';
import { pluralize } from '#lib/utils/text.ts';
import Folder from '~icons/keyline-icons/folder-two-tone';

let { project, actions }: ProjectCardProps = $props();
</script>

{#snippet meta()}
	{#each project.tags as tag (tag.id)}
		<TagBadge name={tag.name} color={tag.color} />
	{/each}
{/snippet}

{#snippet footer()}
	<span class="text-pretty">
		{pluralize(project.environmentCount, 'environment')}
		· {workloadCountsLabel(project)}
	</span>
{/snippet}

<ResourceCard
	id={project.id}
	href={projectHref(project.id)}
	title={project.name}
	description={project.description}
	icon={Folder}
	meta={project.tags.length > 0 ? meta : undefined}
	{footer}
	{actions}
/>
