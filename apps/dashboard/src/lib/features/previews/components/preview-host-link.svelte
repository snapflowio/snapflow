<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';

let { url }: { url: string | null } = $props();
</script>

{#if url}
	<a
		href={url}
		target="_blank"
		rel="noopener noreferrer"
		title={url}
		class="block min-w-0 truncate rounded-sm text-(--text-primary) underline-offset-4 outline-none hover-hover:underline focus-visible:focus-ring"
		onclick={(event) => event.stopPropagation()}
	>
		{new URL(url).host}
	</a>
{:else}
	<EmptyCell />
{/if}
