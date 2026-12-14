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

interface WidgetListRowProps {
	href?: string | null;
	children: Snippet;
	below?: Snippet;
}

let { href, children, below }: WidgetListRowProps = $props();

const rowClass =
	'flex min-w-0 flex-col gap-1.5 border-border border-t py-2 text-sm';
const lineClass = 'flex min-w-0 items-baseline justify-between gap-3';
</script>

<li class="min-w-0">
	{#if href}
		<a
			{href}
			class="{rowClass} rounded-sm outline-none transition-opacity duration-(--motion-quick) focus-visible:focus-ring hover-hover:opacity-60"
		>
			<span class={lineClass}>{@render children()}</span>
			{@render below?.()}
		</a>
	{:else}
		<div class={rowClass}>
			<span class={lineClass}>{@render children()}</span>
			{@render below?.()}
		</div>
	{/if}
</li>
