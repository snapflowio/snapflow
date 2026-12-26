<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NOT_SET = 'Not set';

interface DetailLinesProps {
	lines: readonly string[];
}
</script>

<script lang="ts">
let { lines }: DetailLinesProps = $props();
</script>

{#if lines.length > 0}
	<div class="flex min-w-0 flex-col gap-0.5 text-sm">
		{#each lines as line, index (index)}
			<p
				class={index === 0
					? 'wrap-break-word text-(--text-primary)'
					: 'wrap-break-word text-(--text-muted)'}
			>
				{line}
			</p>
		{/each}
	</div>
{:else}
	<span class="text-(--text-muted) text-sm">{NOT_SET}</span>
{/if}
