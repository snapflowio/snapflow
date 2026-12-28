<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const KEYBOARD_STEP = 8;
const MINIMUM_KEY = 'Home';
const MAXIMUM_KEY = 'End';
const KEY_GROWTH: Readonly<Record<string, number>> = {
	ArrowLeft: 1,
	ArrowRight: -1,
};
</script>

<script lang="ts">
import { cn } from '#lib/utils/utils.ts';
import { pointerResize } from './pointer-resize.ts';

interface ResizeHandleProps {
	label: string;
	value: number;
	min: number;
	max: number;
	widthAt: (clientX: number) => number;
	onResize: (width: number) => void;
	class?: string;
}

let {
	label,
	value,
	min,
	max,
	widthAt,
	onResize,
	class: className,
}: ResizeHandleProps = $props();

function widthForKey(key: string): number | undefined {
	if (key === MINIMUM_KEY) return min;
	if (key === MAXIMUM_KEY) return max;
	const growth = KEY_GROWTH[key];
	return growth === undefined ? undefined : value + growth * KEYBOARD_STEP;
}

function resizeWithKeyboard(event: KeyboardEvent): void {
	const next = widthForKey(event.key);
	if (next === undefined) return;
	event.preventDefault();
	onResize(next);
}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<!-- biome-ignore lint/a11y/useSemanticElements: a focusable window splitter (WAI-ARIA separator widget with aria-valuenow and keyboard resizing); <hr> is a static thematic break and cannot express that widget -->
<div
	{@attach pointerResize({ widthAt, onResize })}
	class={cn(
		'absolute inset-y-0 left-0 w-2 -translate-x-1/2 cursor-ew-resize touch-none outline-none focus-visible:bg-(--focus-ring)',
		className
	)}
	role="separator"
	tabindex="0"
	aria-label={label}
	aria-orientation="vertical"
	aria-valuemin={min}
	aria-valuemax={max}
	aria-valuenow={value}
	onkeydown={resizeWithKeyboard}
></div>
