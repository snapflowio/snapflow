<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Notice from './notice.svelte';

interface WarningsNoticeProps {
	title: string;
	warnings: readonly string[];
}

let { title, warnings }: WarningsNoticeProps = $props();
</script>

{#snippet description()}
	<ul class="mt-1 flex list-disc flex-col gap-1 pl-4">
		{#each new Set(warnings) as warning (warning)}
			<li class="text-pretty">{warning}</li>
		{/each}
	</ul>
{/snippet}

{#if warnings.length > 0}
	<Notice tone="warning" announce={false} {title} {description} />
{/if}
