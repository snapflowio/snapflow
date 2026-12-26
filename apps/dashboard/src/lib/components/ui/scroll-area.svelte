<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { HTMLAttributes } from 'svelte/elements';

const SCROLL_AREA_CLASS =
	'outline-none focus-visible:focus-ring-inset min-h-0 overflow-x-hidden overflow-y-auto overscroll-y-contain';
const SCROLL_AREA_GUTTER_CLASS = 'scrollbar-gutter-stable';
interface ScrollAreaProps
	extends Omit<
		HTMLAttributes<HTMLElement>,
		'aria-label' | 'children' | 'role' | 'tabindex'
	> {
	'aria-label': string;
	gutter?: boolean;
	children: Snippet;
}
</script>

<script lang="ts">
import { keyboardScroll } from '#lib/components/page/keyboard-scroll.ts';
import { cn } from '#lib/utils/utils.ts';

interface ScrollAreaComponentProps extends ScrollAreaProps {
	ref?: HTMLElement | null;
}

let {
	'aria-label': ariaLabel,
	gutter = true,
	children,
	class: className,
	ref = $bindable(null),
	...props
}: ScrollAreaComponentProps = $props();
</script>

<section
	bind:this={ref}
	{...props}
	aria-label={ariaLabel}
	{@attach keyboardScroll}
	class={cn(SCROLL_AREA_CLASS, gutter && SCROLL_AREA_GUTTER_CLASS, className)}
>
	{@render children()}
</section>
