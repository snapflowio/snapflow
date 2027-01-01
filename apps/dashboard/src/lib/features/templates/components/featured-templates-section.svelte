<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface FeaturedTemplatesSectionProps {
	projectId: string;
	environmentId: string;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { templatesQueryOptions } from '#lib/api/templates.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import NewServiceGroup from '#lib/features/environments/components/new-service-group.svelte';
import NewServiceOption from '#lib/features/environments/components/new-service-option.svelte';
import { newTemplateHref } from '#lib/features/environments/lib/environment-routes.ts';
import { featuredTemplates } from '#lib/features/templates/lib/template-gallery.ts';
import { pluralize } from '#lib/utils/text.ts';
import TemplateLogo from './template-logo.svelte';

let { projectId, environmentId }: FeaturedTemplatesSectionProps = $props();

const templatesQuery = createQuery(() => templatesQueryOptions());
const featured = $derived(featuredTemplates(templatesQuery.data ?? []));
const catalogSize = $derived(templatesQuery.data?.length);
</script>

{#snippet allTemplates()}
	<Chip
		size="compact"
		variant="secondary"
		href={newTemplateHref(projectId, environmentId)}
	>
		{catalogSize === undefined
			? 'All templates'
			: `All ${pluralize(catalogSize, 'template')}`}
	</Chip>
{/snippet}

<NewServiceGroup title="Templates" actions={allTemplates}>
	{#each featured as template (template.id)}
		{#snippet logo()}
			<TemplateLogo src={template.logoUrl} darkSrc={template.logoDarkUrl} />
		{/snippet}
		<NewServiceOption
			tile={logo}
			title={template.name}
			description={template.description}
			href={newTemplateHref(projectId, environmentId, template.id)}
		/>
	{/each}
</NewServiceGroup>
