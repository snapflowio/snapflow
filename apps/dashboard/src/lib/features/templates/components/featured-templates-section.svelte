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
import SectionCard from '#lib/components/detail/section-card.svelte';
import NewServiceOption from '#lib/features/environments/components/new-service-option.svelte';
import { newTemplateHref } from '#lib/features/environments/lib/environment-routes.ts';
import { featuredTemplates } from '#lib/features/templates/lib/template-gallery.ts';
import { pluralize } from '#lib/utils/text.ts';
import GridSquares from '~icons/keyline-icons/grid-squares-two-tone';
import LayoutBento from '~icons/keyline-icons/layout-bento-two-tone';
import TemplateLogo from './template-logo.svelte';

let { projectId, environmentId }: FeaturedTemplatesSectionProps = $props();

const templatesQuery = createQuery(() => templatesQueryOptions());
const featured = $derived(featuredTemplates(templatesQuery.data ?? []));
const catalogSize = $derived(templatesQuery.data?.length);
</script>

<SectionCard
	icon={LayoutBento}
	title="Templates"
	description="Start from a ready-made Compose project, then change anything you like."
>
	<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each featured as template (template.id)}
			{#snippet logo()}
				<TemplateLogo src={template.logoUrl} darkSrc={template.logoDarkUrl} />
			{/snippet}
			<NewServiceOption
				tile={logo}
				title={template.name}
				source={template.version}
				description={template.description}
				href={newTemplateHref(projectId, environmentId, template.id)}
			/>
		{/each}
		<NewServiceOption
			tile={{ icon: GridSquares }}
			title="All templates"
			source={catalogSize === undefined
				? 'Catalog'
				: pluralize(catalogSize, 'template')}
			description="Search the full catalog by name or tag."
			href={newTemplateHref(projectId, environmentId)}
		/>
	</ul>
</SectionCard>
