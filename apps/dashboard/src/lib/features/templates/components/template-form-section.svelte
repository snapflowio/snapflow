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

interface TemplateFormSectionProps {
	title: string;
	description?: string;
	children: Snippet;
}

let { title, description, children }: TemplateFormSectionProps = $props();

const titleId = $props.id();
</script>

<section
	aria-labelledby={titleId}
	class="flex min-w-0 flex-col gap-y-8 p-6 md:p-12"
>
	<div class="flex min-w-0 flex-col gap-y-2">
		<h2 id={titleId} class="heading-xxs">{title}</h2>
		{#if description}
			<p class="text-pretty text-(--text-muted) text-sm leading-snug">
				{description}
			</p>
		{/if}
	</div>
	<div class="flex min-w-0 flex-col gap-y-6">{@render children()}</div>
</section>
