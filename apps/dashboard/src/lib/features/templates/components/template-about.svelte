<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template, TemplateLicence } from '@snapflow/api-client';

const LINK_CLASS =
	'inline-flex w-fit items-center gap-1 rounded-sm text-(--text-secondary) text-sm outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) focus-visible:focus-ring';

interface TemplateAboutProps {
	template: Template;
	licences: readonly TemplateLicence[];
}
</script>

<script lang="ts">
import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
import ContextCard from '#lib/components/detail/context-card.svelte';
import TemplateInstructions from '#lib/features/templates/components/template-instructions.svelte';

let { template, licences }: TemplateAboutProps = $props();

const links = $derived([
	...template.presentation.links,
	...licences.map((licence) => ({
		label: licence.spdx ? `${licence.name} (${licence.spdx})` : licence.name,
		url: licence.url,
	})),
]);
</script>

<ContextCard title="About">
	<p class="text-pretty text-(--text-muted) text-sm">
		{template.presentation.description}
	</p>
	{#if template.presentation.instructions.length > 0}
		<div class="flex flex-col gap-2">
			<h3 class="text-(--text-primary) text-sm">Getting started</h3>
			<TemplateInstructions instructions={template.presentation.instructions} />
		</div>
	{/if}
	{#if links.length > 0}
		<div class="flex flex-col gap-2">
			<h3 class="text-(--text-primary) text-sm">Links</h3>
			<ul class="flex flex-col gap-1.5">
				{#each links as link (link.url)}
					<li>
						<a
							href={link.url}
							target="_blank"
							rel="noopener noreferrer"
							class={LINK_CLASS}
						>
							{link.label}
							<ArrowUpRight class="size-3.5 shrink-0" />
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
	<p class="text-(--text-subtle) text-xs">Version {template.appVersion}</p>
</ContextCard>
