<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { Switch as SwitchPrimitives } from 'bits-ui';
import { cn } from '#lib/utils/utils.ts';

let {
	class: className,
	checked = $bindable(false),
	ref = $bindable(null),
	...props
}: Omit<
	SwitchPrimitives.RootProps,
	'children' | 'child' | 'onCheckedChange'
> = $props();
</script>

<SwitchPrimitives.Root
	bind:ref
	bind:checked
	class={cn(
		'group/switch peer relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-[background-color,box-shadow] duration-(--motion-quick) before:absolute before:-inset-3 before:content-[""] focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50',
		'data-[state=unchecked]:bg-well data-[state=unchecked]:inset-ring data-[state=unchecked]:inset-ring-border-control',
		'data-[state=checked]:bg-(--accent-fill) data-[state=checked]:shadow-button-accent hover-hover:data-[state=checked]:bg-(--accent-fill-hover)',
		'forced-colors:border forced-colors:border-[ButtonText] forced-colors:p-px forced-colors:data-[state=checked]:bg-[Highlight]',
		className
	)}
	{...props}
>
	<SwitchPrimitives.Thumb
		class="pointer-events-none flex h-4 w-4 items-center justify-center rounded-full shadow-button transition-[translate,width,background-color] duration-(--motion-quick) ease-out group-enabled/switch:group-active/switch:w-5 data-[state=checked]:translate-x-4 data-[state=checked]:bg-(--text-on-accent) data-[state=unchecked]:bg-(--text-muted) group-enabled/switch:group-active/switch:data-[state=checked]:translate-x-3 forced-colors:data-[state=checked]:bg-[HighlightText] forced-colors:data-[state=unchecked]:bg-[ButtonText]"
	>
		<Check
			aria-hidden="true"
			class="size-2.5 text-(--accent-fill) opacity-0 transition-opacity duration-(--motion-quick) [stroke-width:4] group-data-[state=checked]/switch:opacity-100 forced-colors:text-[Highlight]"
		/>
	</SwitchPrimitives.Thumb>
</SwitchPrimitives.Root>
