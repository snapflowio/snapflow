<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { HTMLButtonAttributes } from 'svelte/elements';

interface ChipTriggerProps extends Omit<HTMLButtonAttributes, 'children'> {
	label: string;
	labelledBy?: string;
	muted?: boolean;
	variant?: 'filled' | 'ghost';
	fullWidth?: boolean;
	ref?: HTMLButtonElement | null;
}

const BASE_CLASS =
	'group flex cursor-pointer items-center justify-between gap-x-2 text-left text-sm outline-none disabled:cursor-not-allowed';
const FILLED_CLASS =
	'field-surface field-raised h-10 px-3 text-(--text-primary) disabled:text-(--text-subtle)';
const GHOST_CLASS =
	'h-8 rounded-full px-3 transition-colors duration-(--motion-quick) text-(--text-primary) hover-hover:bg-surface-active focus-visible:focus-ring disabled:opacity-50 data-[state=open]:bg-surface-active';
</script>

<script lang="ts">
import { cn } from '#lib/utils/utils.ts';
import ChevronsUpDown from '~icons/keyline-icons/chevrons-up-down-two-tone';
import { chipIconSlotClass } from './chip-chrome.ts';

let {
	label,
	labelledBy,
	'aria-label': name,
	muted = false,
	variant = 'filled',
	fullWidth = false,
	class: className,
	ref = $bindable(null),
	...rest
}: ChipTriggerProps = $props();

const uid = $props.id();
const valueId = `${uid}-value`;
</script>

<button
	bind:this={ref}
	type="button"
	{...rest}
	aria-label={name && !labelledBy ? `${name}: ${label}` : undefined}
	aria-labelledby={labelledBy ? `${labelledBy} ${valueId}` : undefined}
	class={cn(
		BASE_CLASS,
		variant === 'filled' ? FILLED_CLASS : GHOST_CLASS,
		fullWidth ? 'flex w-full' : 'inline-flex',
		className
	)}
>
	<span
		id={valueId}
		class={cn('min-w-0 flex-1 truncate', muted && 'text-(--text-subtle)')}
	>
		{label}
	</span>
	<span aria-hidden="true" class={cn(chipIconSlotClass, 'text-(--text-muted)')}>
		<ChevronsUpDown class="size-3.5" />
	</span>
</button>
