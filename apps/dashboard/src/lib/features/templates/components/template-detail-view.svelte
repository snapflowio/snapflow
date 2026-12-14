<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { templateQueryOptions } from '#lib/api/templates.ts';
import SectionError from '#lib/components/app/section-error.svelte';
import PaneConnecting from '#lib/components/pane-connecting.svelte';
import TemplateDeployView from '#lib/features/templates/components/template-deploy-view.svelte';
import { resolve } from '$app/paths';

interface TemplateDetailViewProps {
	templateId: string;
}

let { templateId }: TemplateDetailViewProps = $props();

const template = createQuery(() => templateQueryOptions(templateId));
</script>

<svelte:head>
	<title>{template.data?.presentation.name ?? 'Template'} · Snapflow</title>
</svelte:head>

{#if template.data}
	{#key template.data.id}
		<TemplateDeployView template={template.data} />
	{/key}
{:else if template.isError}
	<SectionError
		title="Couldn't load this template"
		details={template.error.message}
		backHref={resolve('/(app)/(dashboard)/templates')}
		backLabel="Back to templates"
		onRetry={template.refetch}
	/>
{:else}
	<PaneConnecting label="Loading" />
{/if}
