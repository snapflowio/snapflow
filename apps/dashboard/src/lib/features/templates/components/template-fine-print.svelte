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

interface TemplateFinePrintProps {
	text: string;
	class?: ClassValue;
}

let { text, class: className }: TemplateFinePrintProps = $props();
</script>

<p class={cn('text-pretty text-(--text-subtle) text-xs leading-5', className)}>
	{text}
</p>
