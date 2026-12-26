<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Tag } from '@snapflow/api-client';

interface TagBadgesProps {
	tags: readonly Tag[];
	limit?: number;
}
</script>

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';
import TagBadge from './tag-badge.svelte';

let { tags, limit }: TagBadgesProps = $props();

const shown = $derived(tags.slice(0, limit));
const hidden = $derived(tags.slice(shown.length));
</script>

{#each shown as tag (tag.id)}
	<TagBadge name={tag.name} color={tag.color} />
{/each}
{#if hidden.length > 0}
	<Badge
		size="sm"
		variant="outline"
		tooltip={hidden.map(({ name }) => name).join(', ')}
	>
		+{hidden.length}
	</Badge>
{/if}
