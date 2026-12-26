<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface TagBadgeProps {
	name: string;
	color: string | null;
}
</script>

<script lang="ts">
import Badge from '#lib/components/ui/badge.svelte';

let { name, color }: TagBadgeProps = $props();
</script>

<Badge variant="outline" size="sm" class="min-w-0 shrink">
	{#if color}
		<span
			aria-hidden="true"
			class="size-1.5 shrink-0 rounded-full"
			style:background-color={color}
		></span>
	{/if}
	<span class="truncate">{name}</span>
</Badge>
