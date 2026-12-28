<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import OverflowText from '#lib/components/ui/overflow/overflow-text.svelte';
import EmptyCell from './empty-cell.svelte';
import type { ResourceCell } from './resource-table.ts';

let { label, sublabel }: ResourceCell = $props();
</script>

{#if label}
	<span class="flex min-w-0 flex-col">
		<OverflowText text={label} class="text-current" />
		{#if sublabel}
			<span class="truncate text-(--text-muted) text-xs">{sublabel}</span>
		{/if}
	</span>
{:else}
	<EmptyCell />
{/if}
