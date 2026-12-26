<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Component, Snippet } from 'svelte';

export interface SetupChecklistStep {
	id: string;
	title: string;
	done: boolean;
}

interface SetupChecklistCardProps {
	icon: Component<{ class?: string }>;
	title: string;
	summary: string;
	steps: readonly SetupChecklistStep[];
	current: SetupChecklistStep | null;
	actions?: Snippet;
}
</script>

<script lang="ts">
import type { StatusRingShape } from '#lib/components/ui/status/status-ring.svelte';
import StatusRing from '#lib/components/ui/status/status-ring.svelte';
import { cn } from '#lib/utils/utils.ts';

let {
	icon: Icon,
	title,
	summary,
	steps,
	current,
	actions,
}: SetupChecklistCardProps = $props();

const titleId = $props.id();

function labelOf(step: SetupChecklistStep): string {
	if (step.done) return 'Done';
	return step.id === current?.id ? 'Current step' : 'To do';
}

function shapeOf(step: SetupChecklistStep): StatusRingShape {
	if (step.done) return 'check';
	return step.id === current?.id ? 'half' : 'dashed';
}
</script>

<section
	aria-labelledby={titleId}
	class="grid overflow-hidden rounded-2xl border border-border bg-bg lg:grid-cols-2"
>
	<div class="flex flex-col gap-y-4 p-6">
		<div class="flex items-center gap-x-3">
			<span
				aria-hidden="true"
				class="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-5 text-(--text-primary)"
			>
				<Icon class="size-4" />
			</span>
			<h2 id={titleId} class="card-title">{title}</h2>
		</div>
		<p class="text-(--text-muted) text-sm">{summary}</p>
		{#if actions}
			<div class="mt-auto flex flex-wrap items-center gap-2">
				{@render actions()}
			</div>
		{/if}
	</div>
	<ol class="flex flex-col border-border border-t lg:border-t-0 lg:border-l">
		{#each steps as step (step.id)}
			{const active = $derived(step.id === current?.id)}
			<li
				aria-current={active ? 'step' : undefined}
				class={cn(
					'flex min-h-14 items-center gap-3 border-border border-b px-6 py-3 last:border-b-0',
					active && 'bg-surface-3'
				)}
			>
				<StatusRing
					shape={shapeOf(step)}
					tone={step.done ? 'success' : 'neutral'}
					label={labelOf(step)}
				/>
				<span
					class={cn(
						'min-w-0 flex-1 truncate text-sm',
						active ? 'text-(--text-primary)' : 'text-(--text-muted)',
						step.done && 'line-through decoration-(--text-subtle)'
					)}
				>
					{step.title}
				</span>
			</li>
		{/each}
	</ol>
</section>
