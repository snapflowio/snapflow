<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';

interface TemplateTagsProps {
	tags: readonly string[];
}

let { tags }: TemplateTagsProps = $props();
</script>

{#if tags.length > 0}
	<ul class="flex flex-wrap items-center gap-1.5" aria-label="Tags">
		{#each tags as tag (tag)}
			<li><Badge variant="outline" size="sm">{tag}</Badge></li>
		{/each}
	</ul>
{/if}
