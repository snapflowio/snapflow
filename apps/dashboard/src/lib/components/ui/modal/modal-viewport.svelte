<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const STEP_SHIFT_PX = 8;
const STEP_IN_MS = 200;
const STEP_OUT_MS = 120;
const NO_MOTION_MS = 0;
</script>

<script lang="ts">
import { ElementSize } from 'runed';
import type { Snippet } from 'svelte';
import { prefersReducedMotion } from 'svelte/motion';
import { fade, fly } from 'svelte/transition';
import { focusStepContent } from './modal-focus.ts';
import { modals } from './modal-stack.svelte.ts';
import { StepDirection } from './modal-steps.svelte.ts';

interface ModalViewportProps {
	key: string;
	direction?: StepDirection;
	children: Snippet;
}

let {
	key,
	direction = StepDirection.Forward,
	children,
}: ModalViewportProps = $props();

let inner = $state<HTMLElement | null>(null);
const size = new ElementSize(() => inner);
const reduced = $derived(prefersReducedMotion.current);
const height = $derived(size.height > 0 ? `${size.height}px` : undefined);
let mounted = false;

function focusOnStepChange(element: HTMLElement): void {
	if (mounted) focusStepContent(element);
	mounted = true;
}
</script>

<div
	class="min-w-0 overflow-hidden"
	style:height
	style:transition={reduced || !modals.shown
		? undefined
		: 'height var(--motion-standard) var(--ease-standard)'}
>
	<div bind:this={inner} class="grid min-w-0">
		{#key key}
			<div
				class="col-start-1 row-start-1 flex min-w-0 flex-col gap-6 outline-none"
				tabindex="-1"
				in:fly={{
					x: STEP_SHIFT_PX * direction,
					duration: reduced ? NO_MOTION_MS : STEP_IN_MS,
				}}
				out:fade={{ duration: reduced ? NO_MOTION_MS : STEP_OUT_MS }}
				{@attach focusOnStepChange}
			>
				{@render children()}
			</div>
		{/key}
	</div>
</div>
