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

export interface TooltipProps {
	content: string | Snippet;
	shortcut?: string | readonly string[];
	disabled?: boolean;
	preferAbove?: boolean;
	side?: 'top' | 'right' | 'bottom';
	tapToShow?: boolean;
	child: Snippet<[{ props: Record<string, unknown> }]>;
}

const SIDE_OFFSET = 6;
const COLLISION_PADDING = 8;
const TOUCH_POINTER = 'touch';

function describingProps({
	id,
	type,
	tabindex,
	disabled,
	'data-state': state,
	'data-disabled': disabledState,
	...props
}: Record<string, unknown>): Record<string, unknown> {
	return props;
}
</script>

<script lang="ts">
import { mergeProps, Tooltip as TooltipPrimitive } from 'bits-ui';
import { TOOLTIP_SURFACE_CLASS } from '#lib/components/ui/chip/chip-chrome.ts';
import { cn } from '#lib/utils/utils.ts';
import TooltipShortcut from './tooltip-shortcut.svelte';

let {
	content,
	shortcut,
	disabled = false,
	preferAbove = false,
	side = preferAbove ? 'top' : 'bottom',
	tapToShow = false,
	child: renderChild,
}: TooltipProps = $props();

let open = $state(false);

function toggleOnTap(event: PointerEvent): void {
	if (tapToShow && event.pointerType === TOUCH_POINTER) open = !open;
}
</script>

{#snippet label()}
	{#if typeof content === 'string'}
		{content}
	{:else}
		{@render content()}
	{/if}
{/snippet}

<TooltipPrimitive.Root
	bind:open
	{disabled}
	disableCloseOnTriggerClick={tapToShow}
>
	<TooltipPrimitive.Trigger>
		{#snippet child({ props })}
			{@render renderChild({
				props: mergeProps(describingProps(props), { onpointerup: toggleOnTap }),
			})}
		{/snippet}
	</TooltipPrimitive.Trigger>
	{#if open}
		<TooltipPrimitive.Portal>
			<TooltipPrimitive.Content
				role="tooltip"
				{side}
				sideOffset={SIDE_OFFSET}
				collisionPadding={COLLISION_PADDING}
				class={cn(
					TOOLTIP_SURFACE_CLASS,
					'z-(--z-tooltip) animate-in fade-in-0 duration-(--motion-quick) motion-reduce:animate-none'
				)}
			>
				{#if shortcut}
					<TooltipShortcut keys={shortcut}>{@render label()}</TooltipShortcut>
				{:else}
					{@render label()}
				{/if}
			</TooltipPrimitive.Content>
		</TooltipPrimitive.Portal>
	{/if}
</TooltipPrimitive.Root>
