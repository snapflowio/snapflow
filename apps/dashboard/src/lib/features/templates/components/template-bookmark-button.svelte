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
import Star from '@lucide/svelte/icons/star';
import { createMutation } from '@tanstack/svelte-query';
import { bookmarkTemplateMutationOptions } from '#lib/api/templates.ts';
import IconButton from '#lib/components/ui/icon-button.svelte';
import { cn } from '#lib/utils/utils.ts';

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
	<Star
		class={cn('size-4', bookmarked && 'fill-current text-(--badge-amber-text)')}
	/>
</IconButton>
