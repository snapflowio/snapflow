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
		'group/switch peer switch-track relative isolate inline-flex h-5.5 w-10.5 shrink-0 cursor-pointer items-center rounded-full p-0.75 before:absolute before:-inset-3 before:content-[""] focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-45 forced-colors:p-0.5',
		className
	)}
	{...props}
>
	<SwitchPrimitives.Thumb
		class="pointer-events-none z-1 block size-4 rounded-full shadow-(--shadow-switch-thumb) transition-[translate,width] duration-(--motion-standard) ease-standard group-enabled/switch:group-active/switch:w-4.5 data-[state=checked]:translate-x-5 data-[state=checked]:bg-(image:--switch-thumb-on) data-[state=unchecked]:bg-(image:--switch-thumb-off) group-enabled/switch:group-active/switch:data-[state=checked]:translate-x-4.5 forced-colors:bg-none forced-colors:data-[state=checked]:bg-[HighlightText] forced-colors:data-[state=unchecked]:bg-[ButtonText]"
	/>
</SwitchPrimitives.Root>
