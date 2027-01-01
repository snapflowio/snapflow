<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const INPUT_KEYS: ReadonlySet<string> = new Set([
	'ArrowLeft',
	'ArrowRight',
	'Backspace',
	'Delete',
	'End',
	'Home',
]);
const SEARCH_RESULT_ATTRIBUTE = 'data-search-result';
const FIRST_RESULT_SELECTOR = `[${SEARCH_RESULT_ATTRIBUTE}]:not([data-disabled], [aria-disabled="true"])`;
const MENU_SELECTOR = '[data-dropdown-menu-content]';
const ENTER_KEY = 'Enter';

export const SEARCH_RESULT_PROPS = { [SEARCH_RESULT_ATTRIBUTE]: '' } as const;

function editsInput(event: KeyboardEvent): boolean {
	if (event.isComposing || INPUT_KEYS.has(event.key)) return true;
	return (
		event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
	);
}
</script>

<script lang="ts">
import type { HTMLInputAttributes } from 'svelte/elements';
import { cn } from '#lib/utils/utils.ts';
import Search from '~icons/keyline-icons/search-two-tone';

interface DropdownMenuSearchInputProps extends HTMLInputAttributes {
	ref?: HTMLInputElement | null;
}

let {
	class: className,
	onkeydown,
	value = $bindable(),
	ref = $bindable(null),
	...rest
}: DropdownMenuSearchInputProps = $props();

function focusOnMount(input: HTMLInputElement): () => void {
	const frame = requestAnimationFrame(() => input.focus());
	return () => cancelAnimationFrame(frame);
}

function handleKeydown(
	event: KeyboardEvent & { currentTarget: EventTarget & HTMLInputElement }
): void {
	onkeydown?.(event);
	if (editsInput(event)) {
		event.stopPropagation();
		return;
	}
	if (event.key === ENTER_KEY) {
		event.preventDefault();
		event.stopPropagation();
		event.currentTarget
			.closest(MENU_SELECTOR)
			?.querySelector<HTMLElement>(FIRST_RESULT_SELECTOR)
			?.click();
	}
}
</script>

<div
	class="-mx-1.5 -mt-1.5 mb-1.5 flex h-9 shrink-0 items-center gap-2 border-border border-b px-3.5 has-[:focus-visible]:border-(--accent)"
>
	<Search class="size-3.5 shrink-0 text-(--text-muted)" />
	<input
		bind:this={ref}
		bind:value
		{@attach focusOnMount}
		onkeydown={handleKeydown}
		class={cn(
			'h-full w-full bg-transparent text-(--text-primary) text-[13px] outline-none placeholder:text-(--text-subtle) focus:outline-none',
			className
		)}
		{...rest}
	>
</div>
