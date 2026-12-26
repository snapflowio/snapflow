<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface TemplateOriginProps {
	templateId: string;
	projectId: string;
	environmentId: string;
}
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { templateQueryOptions } from '#lib/api/templates.ts';
import { newTemplateHref } from '#lib/features/environments/lib/environment-routes.ts';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import { TEMPLATE_READ_PERMISSION } from '#lib/features/templates/lib/template-gallery.ts';
import TemplateLogo from './template-logo.svelte';

let { templateId, projectId, environmentId }: TemplateOriginProps = $props();

const permission = getOrganizationPermission();
const canRead = $derived(permission.can(TEMPLATE_READ_PERMISSION));
const templateQuery = createQuery(() => ({
	...templateQueryOptions(templateId),
	enabled: canRead,
}));
const template = $derived(templateQuery.data);
</script>

<p class="flex min-w-0 items-center gap-2 text-(--text-muted) text-sm">
	Created from the
	{#if canRead}
		<a
			href={newTemplateHref(projectId, environmentId, templateId)}
			class="flex min-w-0 items-center gap-1.5 rounded-sm font-medium text-(--text-primary) underline-offset-4 outline-none hover-hover:underline focus-visible:focus-ring"
		>
			{#if template}
				<TemplateLogo
					src={template.logoUrl}
					darkSrc={template.logoDarkUrl}
					size="xs"
				/>
			{/if}
			<span class="truncate">{template?.name ?? templateId}</span>
		</a>
	{:else}
		<span class="truncate font-medium text-(--text-primary)">{templateId}</span>
	{/if}
	template
</p>
