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
	'group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface-1';
const LINK_CARD_CLASS =
	'outline-none transition-colors duration-(--motion-quick) hover-hover:border-border-strong hover-hover:bg-surface-3 focus-visible:focus-ring';
const DEPLOY_LABEL = 'Deploy';

interface TemplateCardProps {
	template: Template;
	href: string;
}
</script>

<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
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
	<div class="flex min-w-0 flex-1 flex-col gap-y-6 p-6">
		<TemplateIcon
			{template}
			size="lg"
			class={unavailable ? 'opacity-60' : undefined}
		/>
		<div class="flex min-w-0 flex-col gap-y-1">
			<h3
				class={cn(
					'truncate text-base',
					unavailable ? 'text-(--text-muted)' : 'text-(--text-primary)'
				)}
			>
				{template.presentation.name}
			</h3>
			<p class="line-clamp-2 text-pretty text-(--text-muted) text-sm">
				{template.presentation.tagline}
			</p>
		</div>
		{#if template.presentation.legalNotice}
			<TemplateFinePrint
				text={template.presentation.legalNotice}
				class="mt-auto"
			/>
		{/if}
	</div>
	<div
		class="flex min-h-14 min-w-0 items-center justify-between gap-x-3 border-border border-t px-6 py-3"
	>
		<span class="truncate text-(--text-muted) text-sm tabular-nums">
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
		{:else}
			<span
				class="inline-flex shrink-0 items-center gap-x-1 text-(--text-subtle) text-sm transition-colors duration-(--motion-quick) group-hover:text-(--text-primary)"
			>
				{DEPLOY_LABEL}
				<ArrowRight
					class="size-3.5 transition-transform duration-(--motion-quick) group-hover:translate-x-0.5 motion-reduce:transition-none"
				/>
			</span>
		{/if}
	</div>
{/snippet}

{#if unavailable}
	<div aria-disabled="true" class={CARD_CLASS}>{@render body()}</div>
{:else}
	<a {href} class={cn(CARD_CLASS, LINK_CARD_CLASS)}>{@render body()}</a>
{/if}
