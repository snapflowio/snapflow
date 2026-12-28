<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template } from '@snapflow/api-client';

interface TemplateDetailsProps {
	template: Template;
}

const COMPOSE_LABEL = 'Compose file';
const SECTION_CLASS = 'flex flex-col gap-y-2';
</script>

<script lang="ts">
import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
import Globe from '@lucide/svelte/icons/globe';
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import DetailDisclosure from '#lib/components/detail/detail-disclosure.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { templateLinks } from '#lib/features/templates/lib/template-links.ts';
import MarkdownPreview from '#lib/features/workloads/components/files/markdown-preview.svelte';
import TemplateLogo from './template-logo.svelte';
import TemplateTags from './template-tags.svelte';

let { template }: TemplateDetailsProps = $props();

const links = $derived(templateLinks(template));
</script>

<div class="flex min-w-0 items-start gap-4">
	<TemplateLogo
		src={template.logoUrl}
		darkSrc={template.logoDarkUrl}
		size="lg"
	/>
	<div class="flex min-w-0 flex-col gap-1">
		<p class="text-(--text-muted) text-xs">Version {template.version}</p>
		<p class="text-pretty text-(--text-body) text-sm">
			{template.description}
		</p>
	</div>
</div>

{#if links.length > 0}
	<div class="flex flex-wrap gap-2">
		{#each links as link (link.kind)}
			<Chip
				variant="secondary"
				size="compact"
				href={link.href}
				target="_blank"
				rel="noopener noreferrer"
				rightIcon={ArrowUpRight}
			>
				{link.label}
			</Chip>
		{/each}
	</div>
{/if}

<TemplateTags tags={template.tags} />

<section class={SECTION_CLASS}>
	<h3 class="card-title">Services</h3>
	<ul class="flex flex-wrap gap-1.5">
		{#each template.services as service (service)}
			<li><Badge size="sm" class="font-mono">{service}</Badge></li>
		{/each}
	</ul>
</section>

{#if template.domains.length > 0}
	<section class={SECTION_CLASS}>
		<h3 class="card-title">Domains</h3>
		<ul class="flex flex-col gap-1.5 text-(--text-body)">
			{#each template.domains as domain, index (index)}
				<li class="flex min-w-0 items-center gap-2">
					<Globe class="size-3.5 shrink-0 text-(--text-icon)" />
					<span class="truncate font-mono text-xs">
						{domain.serviceName}:{domain.port}{domain.path ?? ''}
					</span>
				</li>
			{/each}
		</ul>
		<p class="text-(--text-muted) text-xs">
			Each gets a generated address with HTTPS.
		</p>
	</section>
{/if}

{#if template.instructions}
	<section class={SECTION_CLASS}>
		<h3 class="card-title">Instructions</h3>
		<div class="max-h-96 overflow-hidden rounded-xl border border-border">
			<MarkdownPreview content={template.instructions} />
		</div>
	</section>
{/if}

<DetailDisclosure showLabel="Show Compose file" hideLabel="Hide Compose file">
	<CodeEditor
		value={template.compose}
		language={CodeEditorLanguage.Yaml}
		ariaLabel={COMPOSE_LABEL}
		readOnly
		class="h-[min(480px,50vh)]"
	/>
</DetailDisclosure>
