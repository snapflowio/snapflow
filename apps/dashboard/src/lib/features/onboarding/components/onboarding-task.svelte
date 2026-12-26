<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import type { StepperRing } from '#lib/components/stepper/stepper-layout.svelte';
import StatusRing from '#lib/components/ui/status/status-ring.svelte';

interface OnboardingTaskProps {
	ring: StepperRing;
	title: string;
	description?: string;
	action?: Snippet;
}

let { ring, title, description, action }: OnboardingTaskProps = $props();
</script>

<li class="flex flex-wrap items-center gap-3 px-4 py-3">
	<StatusRing {...ring} class="size-5 shrink-0" />
	<div class="flex min-w-0 flex-1 basis-40 flex-col gap-y-0.5">
		<span class="text-(--text-primary) text-sm">{title}</span>
		{#if description}
			<span class="text-(--text-subtle) text-xs">{description}</span>
		{/if}
	</div>
	{#if action}
		<div class="shrink-0">{@render action()}</div>
	{/if}
</li>
