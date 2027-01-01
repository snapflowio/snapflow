<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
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
		'group/switch peer relative inline-flex h-5 w-8.5 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-(--motion-quick) before:absolute before:-inset-3 before:content-[""] focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-40',
		'data-[state=unchecked]:bg-(--switch-track) hover-hover:enabled:data-[state=unchecked]:bg-(--switch-track-hover)',
		'data-[state=checked]:bg-(--accent-fill) hover-hover:enabled:data-[state=checked]:bg-(--accent-fill-hover)',
		'forced-colors:border forced-colors:border-[ButtonText] forced-colors:p-px forced-colors:data-[state=checked]:bg-[Highlight]',
		className
	)}
	{...props}
>
	<SwitchPrimitives.Thumb
		class="pointer-events-none block size-4 rounded-full bg-(--switch-thumb) shadow-(--shadow-switch-thumb) transition-[translate,width] duration-(--motion-quick) ease-out group-enabled/switch:group-active/switch:w-4.5 data-[state=checked]:translate-x-3.5 group-enabled/switch:group-active/switch:data-[state=checked]:translate-x-3 forced-colors:data-[state=checked]:bg-[HighlightText] forced-colors:data-[state=unchecked]:bg-[ButtonText]"
	/>
</SwitchPrimitives.Root>
