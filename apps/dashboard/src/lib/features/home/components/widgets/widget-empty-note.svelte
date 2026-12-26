<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import { cn } from '#lib/utils/utils.ts';

interface WidgetEmptyNoteProps {
	text: string;
	class?: ClassValue;
}

let { text, class: className }: WidgetEmptyNoteProps = $props();
</script>

<p
	class={cn(
		'truncate border-border border-t py-2 text-(--text-muted) text-sm',
		className
	)}
>
	{text}
</p>
