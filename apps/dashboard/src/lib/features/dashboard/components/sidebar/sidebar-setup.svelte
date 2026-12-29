<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const LABEL = 'Getting started';
const VIEWBOX = '0 0 16 16';
const CENTER = 8;
const RADIUS = 6.25;
const STROKE = 2;
const FULL_CIRCLE = 1;
</script>

<script lang="ts">
import {
	SIDEBAR_COLLAPSED_FADE_CLASS,
	SIDEBAR_ICON_CLASS,
	SIDEBAR_IDLE_CLASS,
	SIDEBAR_LABEL_CLASS,
	SIDEBAR_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import type { SetupStep } from '#lib/features/home/lib/setup-attention.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarTooltip from './sidebar-tooltip.svelte';

let { steps }: { steps: readonly SetupStep[] } = $props();

const done = $derived(steps.filter((step) => step.done).length);
const progress = $derived(done / steps.length);
</script>

{#snippet arc(length: number, className: string)}
	<circle
		cx={CENTER}
		cy={CENTER}
		r={RADIUS}
		pathLength={FULL_CIRCLE}
		stroke="currentColor"
		stroke-width={STROKE}
		stroke-dasharray={`${length} ${FULL_CIRCLE}`}
		class={className}
	/>
{/snippet}

<SidebarTooltip label={`${LABEL}: ${done} of ${steps.length} done`}>
	{#snippet child({ props })}
		<a
			{...props}
			href={resolvePath(Path.HOME)}
			class={cn(SIDEBAR_ROW_CLASS, SIDEBAR_IDLE_CLASS)}
		>
			<svg
				viewBox={VIEWBOX}
				fill="none"
				aria-hidden="true"
				class={cn(SIDEBAR_ICON_CLASS, '-rotate-90')}
			>
				{@render arc(FULL_CIRCLE, 'text-surface-6')}
				{#if progress > 0}
					{@render arc(
						progress,
						'text-(--accent) transition-[stroke-dasharray] duration-(--motion-emphasis) motion-reduce:transition-none'
					)}
				{/if}
			</svg>
			<span class={SIDEBAR_LABEL_CLASS}>{LABEL}</span>
			<span
				class={cn(
					'shrink-0 text-(--text-subtle) text-xs tabular-nums',
					SIDEBAR_COLLAPSED_FADE_CLASS
				)}
			>
				<span aria-hidden="true">{`${done}/${steps.length}`}</span>
				<span class="sr-only">{`${done} of ${steps.length} done`}</span>
			</span>
		</a>
	{/snippet}
</SidebarTooltip>
