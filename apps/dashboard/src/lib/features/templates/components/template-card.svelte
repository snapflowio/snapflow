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

const CARD_CLASS =
	'flex min-w-0 flex-col gap-y-4 rounded-2xl border border-border bg-surface-1 p-5';
const LINK_CARD_CLASS =
	'outline-none transition-colors duration-(--motion-quick) hover-hover:bg-surface-3 focus-visible:focus-ring';

interface TemplateCardProps {
	template: Template;
	href: string;
}
</script>

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';
import TemplateFinePrint from '#lib/features/templates/components/template-fine-print.svelte';
import TemplateIcon from '#lib/features/templates/components/template-icon.svelte';
import {
	templateUnavailableDetail,
	templateUnavailableLabel,
} from '#lib/features/templates/lib/template-catalog.ts';
import { templateResourceSummary } from '#lib/features/templates/lib/template-resources.ts';
import { cn } from '#lib/utils/utils.ts';

let { template, href }: TemplateCardProps = $props();

const unavailable = $derived(templateUnavailableLabel(template));
const summary = $derived(templateResourceSummary(template.resources));
</script>

{#snippet body()}
	<div class="flex min-w-0 items-start gap-x-4">
		<TemplateIcon {template} class={unavailable ? 'opacity-60' : undefined} />
		<div class="flex min-w-0 flex-col gap-y-1">
			<h3
				class={cn(
					'truncate text-sm',
					unavailable ? 'text-(--text-muted)' : 'text-(--text-primary)'
				)}
			>
				{template.presentation.name}
			</h3>
			<p class="line-clamp-2 text-pretty text-(--text-muted) text-sm">
				{template.presentation.tagline}
			</p>
		</div>
	</div>
	{#if template.presentation.legalNotice}
		<TemplateFinePrint text={template.presentation.legalNotice} />
	{/if}
	<div class="mt-auto flex min-w-0 items-center justify-between gap-x-3">
		<span class="truncate text-(--text-subtle) text-xs tabular-nums">
			{summary}
		</span>
		{#if unavailable}
			<Badge
				variant="outline"
				size="sm"
				tooltip={templateUnavailableDetail(template) ?? undefined}
			>
				{unavailable}
			</Badge>
		{/if}
	</div>
{/snippet}

{#if unavailable}
	<div aria-disabled="true" class={CARD_CLASS}>{@render body()}</div>
{:else}
	<a {href} class={cn(CARD_CLASS, LINK_CARD_CLASS)}>{@render body()}</a>
{/if}
