<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { cva } from 'class-variance-authority';

export const INDETERMINATE = 'indeterminate';

export type CheckboxState = boolean | typeof INDETERMINATE;

const checkboxVariants = cva(
	[
		'peer relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[5px] border outline-none transition-[background-color,border-color] duration-(--motion-quick)',
		'border-border-control bg-well text-(--text-on-accent) shadow-(--shadow-field) aria-invalid:border-(--error) hover-hover:border-(--text-subtle)',
		'before:absolute before:-inset-1.5 before:content-[""] pointer-coarse:before:-inset-3',
		'focus-visible:focus-ring',
		'data-disabled:cursor-not-allowed data-disabled:opacity-50',
		'data-[state=checked]:border-(--accent-fill) data-[state=checked]:bg-(--accent-fill) data-[state=checked]:shadow-button-accent',
		'hover-hover:data-[state=checked]:border-(--accent-fill-hover) hover-hover:data-[state=checked]:bg-(--accent-fill-hover)',
		'data-[state=indeterminate]:border-(--accent-fill) data-[state=indeterminate]:bg-(--accent-fill) data-[state=indeterminate]:shadow-button-accent',
	].join(' '),
	{
		variants: {
			size: {
				sm: 'size-3.5',
				md: 'size-4',
			},
		},
		defaultVariants: {
			size: 'md',
		},
	}
);
const checkboxIconVariants = cva(
	'absolute transition-[opacity,scale] duration-(--motion-quick) ease-(--ease-out) motion-reduce:transition-none',
	{
		variants: {
			size: {
				sm: 'size-2.5 *:[stroke-width:4]',
				md: 'size-3 *:[stroke-width:3.5]',
			},
			shown: {
				true: 'scale-100 opacity-100',
				false: 'scale-50 opacity-0',
			},
		},
		defaultVariants: {
			size: 'md',
			shown: false,
		},
	}
);
</script>

<script lang="ts">
import { Checkbox as CheckboxPrimitive } from 'bits-ui';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '#lib/utils/utils.ts';
import Check from '~icons/keyline-icons/check-two-tone';
import Minus from '~icons/keyline-icons/minus-two-tone';

interface CheckboxProps
	extends Omit<
			CheckboxPrimitive.RootProps,
			'checked' | 'indeterminate' | 'children' | 'child'
		>,
		VariantProps<typeof checkboxVariants> {
	checked?: CheckboxState;
}

let {
	class: className,
	size,
	checked = false,
	ref = $bindable(null),
	...props
}: CheckboxProps = $props();
</script>

<CheckboxPrimitive.Root
	bind:ref
	class={cn(checkboxVariants({ size }), className)}
	checked={checked === true}
	indeterminate={checked === INDETERMINATE}
	{...props}
>
	{#snippet children({ checked: isChecked, indeterminate: isIndeterminate })}
		<Check
			aria-hidden="true"
			class={checkboxIconVariants({
				size,
				shown: isChecked && !isIndeterminate,
			})}
		/>
		<Minus
			aria-hidden="true"
			class={checkboxIconVariants({ size, shown: isIndeterminate })}
		/>
	{/snippet}
</CheckboxPrimitive.Root>
