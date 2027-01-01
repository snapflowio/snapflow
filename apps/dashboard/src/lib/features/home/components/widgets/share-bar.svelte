<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MINIMUM_VISIBLE_PERCENT = 1;
</script>

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import { prefersReducedMotion } from 'svelte/motion';
import { cn } from '#lib/utils/utils.ts';

interface ShareBarProps {
	percent: number;
	highlighted?: boolean;
	class?: ClassValue;
}

let { percent, highlighted = true, class: className }: ShareBarProps = $props();

const width = $derived(
	percent > 0 ? Math.max(MINIMUM_VISIBLE_PERCENT, percent) : 0
);
</script>

<span
	aria-hidden="true"
	class={cn(
		'block h-1 w-full overflow-hidden rounded-full bg-surface-active',
		className
	)}
>
	<span
		class={cn(
			'block h-full rounded-full bg-(--chart-primary)',
			!highlighted && 'opacity-40',
			!prefersReducedMotion.current &&
				'transition-[width] duration-(--motion-emphasis) ease-(--ease-enter)'
		)}
		style:width={`${width}%`}
	></span>
</span>
