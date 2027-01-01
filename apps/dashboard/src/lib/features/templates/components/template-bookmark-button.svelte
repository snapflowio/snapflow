<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ClassValue } from 'svelte/elements';

interface TemplateBookmarkButtonProps {
	templateId: string;
	name: string;
	bookmarked: boolean;
	class?: ClassValue;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { bookmarkTemplateMutationOptions } from '#lib/api/templates.ts';
import IconButton from '#lib/components/ui/icon-button.svelte';
import StarFill from '~icons/keyline-icons/star-fill';
import Star from '~icons/keyline-icons/star-two-tone';

let {
	templateId,
	name,
	bookmarked,
	class: className,
}: TemplateBookmarkButtonProps = $props();

const bookmark = createMutation(() => bookmarkTemplateMutationOptions());
const label = $derived(
	bookmarked ? `Remove ${name} from bookmarks` : `Bookmark ${name}`
);
</script>

<IconButton
	{label}
	size="md"
	class={className}
	onclick={() => bookmark.mutate({ templateId, bookmarked: !bookmarked })}
>
	{#if bookmarked}
		<StarFill class="size-4 text-(--badge-amber-text)" />
	{:else}
		<Star class="size-4" />
	{/if}
</IconButton>
