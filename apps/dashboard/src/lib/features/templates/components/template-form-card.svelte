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

interface TemplateFormCardProps {
	children: Snippet;
	footer?: Snippet;
}

let { children, footer }: TemplateFormCardProps = $props();
</script>

<div
	class="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-3xl border border-border md:rounded-4xl"
>
	{@render children()}
	{#if footer}
		<div
			class="flex flex-wrap items-center justify-end gap-2 bg-surface-1 px-6 py-4 md:px-12"
		>
			{@render footer()}
		</div>
	{/if}
</div>
