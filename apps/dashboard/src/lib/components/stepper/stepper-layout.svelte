<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { StatusRingProps } from '#lib/components/ui/status/status-ring.svelte';

export type StepperRing = Pick<
	StatusRingProps,
	'shape' | 'tone' | 'live' | 'label'
>;

export interface StepperStep {
	title: string;
	description: string;
	ring: StepperRing;
}

export const STEPPER_RING = {
	Done: { shape: 'check', tone: 'success', live: false, label: 'Done' },
	Current: { shape: 'half', tone: 'neutral', live: true, label: 'In progress' },
	Waiting: { shape: 'empty', tone: 'neutral', live: false, label: 'To do' },
	Failed: { shape: 'cross', tone: 'error', live: false, label: 'Failed' },
} as const satisfies Record<string, StepperRing>;

interface StepperLayoutProps {
	title: string;
	titleLevel?: 1 | 2;
	description: string;
	steps: readonly StepperStep[];
	currentIndex: number;
	heading: string;
	lead: string;
	footer?: Snippet;
	children: Snippet;
}

const BRAND_MARK_SIZE = 32;
</script>

<script lang="ts">
import { watch } from 'runed';
import BrandMark from '#lib/components/brand/brand-mark.svelte';
import { PAGE_TITLE_CLASS } from '#lib/components/page/page-layout.ts';
import StatusRing from '#lib/components/ui/status/status-ring.svelte';
import { cn } from '#lib/utils/utils.ts';

let {
	title,
	titleLevel = 1,
	description,
	steps,
	currentIndex,
	heading,
	lead,
	footer,
	children,
}: StepperLayoutProps = $props();

const positionId = $props.id();
let headingElement = $state<HTMLElement | null>(null);

watch(
	() => currentIndex,
	() => headingElement?.focus(),
	{ lazy: true }
);
</script>

<div class="grid w-full gap-x-8 lg:grid-cols-[320px_minmax(0,1fr)]">
	<aside
		class="flex w-full min-w-0 flex-col justify-between gap-y-8 py-2 lg:pt-8 lg:pb-4"
	>
		<div class="flex flex-col gap-y-8">
			<div class="flex flex-col gap-y-4">
				<BrandMark size={BRAND_MARK_SIZE} />
				<div class="flex flex-col gap-y-2">
					<svelte:element this={`h${titleLevel}`} class={PAGE_TITLE_CLASS}>
						{title}
					</svelte:element>
					<p class="text-balance text-(--text-muted) text-sm">{description}</p>
				</div>
			</div>
			<ol class="flex flex-col gap-y-1" aria-label="Steps">
				{#each steps as item, index (item.title)}
					<li
						aria-current={index === currentIndex ? 'step' : undefined}
						class={cn(
							'flex gap-x-3 rounded-lg px-3 py-2.5 transition-colors duration-(--motion-quick)',
							index === currentIndex && 'bg-surface-3'
						)}
					>
						<StatusRing
							{...item.ring}
							class={cn(
								'mt-0.5 size-5 shrink-0',
								index === currentIndex && 'text-(--accent)'
							)}
						/>
						<div class="flex min-w-0 flex-col gap-y-0.5">
							<span
								class={cn(
									'text-sm',
									index === currentIndex
										? 'text-(--text-primary)'
										: 'text-(--text-muted)'
								)}
							>
								{item.title}
							</span>
							<span class="text-(--text-subtle) text-xs">
								{item.description}
							</span>
						</div>
					</li>
				{/each}
			</ol>
		</div>
		{#if footer}
			<div class="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2">
				{@render footer()}
			</div>
		{/if}
	</aside>
	<section
		aria-label={heading}
		class="flex min-w-0 flex-1 flex-col justify-center py-8 lg:overflow-hidden lg:min-h-[34rem] lg:rounded-xl lg:border lg:border-border lg:bg-bg lg:px-12"
	>
		<div class="mx-auto flex w-full max-w-xl flex-col gap-y-6">
			<div class="flex flex-col gap-y-2">
				<span id={positionId} class="text-(--text-subtle) text-sm tabular-nums">
					Step {currentIndex + 1} of {steps.length}
				</span>
				<h2
					bind:this={headingElement}
					tabindex="-1"
					aria-describedby={positionId}
					class="heading-xs outline-none"
				>
					{heading}
				</h2>
				<p class="text-(--text-muted) text-sm">{lead}</p>
			</div>
			{@render children()}
		</div>
	</section>
</div>
