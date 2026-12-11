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

interface TemplatePanelSectionProps {
	title?: string;
	children: Snippet;
}

let { title, children }: TemplatePanelSectionProps = $props();

const titleId = $props.id();
</script>

<section
	aria-labelledby={title ? titleId : undefined}
	class="flex min-w-0 flex-col gap-y-4 p-6"
>
	{#if title}
		<h2 id={titleId} class="font-medium text-(--text-primary) text-sm">
			{title}
		</h2>
	{/if}
	{@render children()}
</section>
