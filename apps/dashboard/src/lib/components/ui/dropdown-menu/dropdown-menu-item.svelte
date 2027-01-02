<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SELECTION_ROLE = {
	single: 'menuitemradio',
	multiple: 'menuitemcheckbox',
} as const;

function preventActivation(event: Event): void {
	event.preventDefault();
}
</script>

<script lang="ts">
import {
	type DropdownMenuItemProps,
	DropdownMenu as DropdownMenuPrimitive,
	mergeProps,
} from 'bits-ui';
import Kbd from '#lib/components/ui/kbd.svelte';
import Tooltip from '#lib/components/ui/tooltip/tooltip.svelte';
import { cn } from '#lib/utils/utils.ts';
import Check from '~icons/keyline-icons/check-two-tone';
import Info from '~icons/keyline-icons/info-two-tone';
import {
	MENU_ROW_BASE_CLASS,
	MENU_ROW_HIGHLIGHT_CLASS,
	MENU_ROW_SELECTED_CLASS,
	MENU_ROW_SIZES,
	MENU_SHORTCUT_CLASS,
	MENU_TRAILING_ICON_CLASS,
	type MenuRowSize,
} from './dropdown-menu-styles.ts';

interface DropdownMenuItemComponentProps extends DropdownMenuItemProps {
	inset?: boolean;
	active?: boolean;
	destructive?: boolean;
	size?: MenuRowSize;
	checked?: boolean;
	multiple?: boolean;
	shortcut?: string | readonly string[];
	disabledReason?: string;
}

let {
	class: className,
	inset,
	active,
	destructive,
	size = 'md',
	checked,
	multiple = false,
	shortcut,
	disabledReason,
	disabled,
	closeOnSelect,
	onSelect,
	children,
	child: renderChild,
	ref = $bindable(null),
	...rest
}: DropdownMenuItemComponentProps = $props();

const uid = $props.id();
const reasonId = `${uid}-reason`;
const blocked = $derived(Boolean(disabledReason));
const rowClass = $derived(
	cn(
		MENU_ROW_BASE_CLASS,
		MENU_ROW_SIZES[size],
		active ? MENU_ROW_SELECTED_CLASS : MENU_ROW_HIGHLIGHT_CLASS,
		destructive && 'text-(--text-error) [&_svg]:text-(--text-error)',
		inset && 'pl-7',
		className
	)
);
const selectionProps = $derived(
	checked === undefined
		? undefined
		: {
				role: SELECTION_ROLE[multiple ? 'multiple' : 'single'],
				'aria-checked': checked,
			}
);
const blockedProps = $derived(
	blocked
		? {
				'aria-disabled': true,
				'aria-describedby': reasonId,
				onclick: preventActivation,
			}
		: undefined
);
</script>

{#snippet item(tooltipProps?: Record<string, unknown>)}
	<DropdownMenuPrimitive.Item
		bind:ref
		class={rowClass}
		disabled={disabled && !blocked}
		closeOnSelect={blocked ? false : closeOnSelect}
		onSelect={blocked ? undefined : onSelect}
		{...rest}
	>
		{#snippet child({ props })}
			{const itemProps = $derived(
				mergeProps(props, tooltipProps, selectionProps, blockedProps)
			)}
			{#if renderChild}
				{@render renderChild({ props: itemProps })}
			{:else}
				<div {...itemProps}>
					{@render children?.()}
					{#if checked}
						<Check aria-hidden="true" class={MENU_TRAILING_ICON_CLASS} />
					{/if}
					{#if shortcut}
						<Kbd keys={shortcut} class={MENU_SHORTCUT_CLASS} />
					{/if}
					{#if blocked}
						<Info aria-hidden="true" class={MENU_TRAILING_ICON_CLASS} />
					{/if}
				</div>
			{/if}
		{/snippet}
	</DropdownMenuPrimitive.Item>
{/snippet}

{#if disabledReason}
	<Tooltip content={disabledReason} tapToShow>
		{#snippet child({ props })}
			{@render item(props)}
		{/snippet}
	</Tooltip>
	<span id={reasonId} hidden>{disabledReason}</span>
{:else}
	{@render item()}
{/if}
