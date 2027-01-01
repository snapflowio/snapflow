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
import type { ClassValue, HTMLInputAttributes } from 'svelte/elements';
import type { FieldContent } from './field-content.svelte';
import type { FieldWidth } from './field-layout.ts';

type NativeInputProps = Omit<
	HTMLInputAttributes,
	| 'children'
	| 'class'
	| 'name'
	| 'onblur'
	| 'onchange'
	| 'oninput'
	| 'size'
	| 'value'
>;

interface TextFieldProps extends NativeInputProps {
	class?: ClassValue;
	startAdornment?: Snippet;
	endAdornment?: Snippet;
	inputRef?: HTMLInputElement | null;
	hint?: FieldContent;
	label: FieldContent;
	labelExtra?: Snippet;
	monospace?: boolean;
	secret?: boolean;
	width?: FieldWidth;
}
</script>

<script lang="ts">
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import FieldFrame from './field-frame.svelte';
import { FIELD_WIDTH_CLASS } from './field-layout.ts';
import { useFieldContext } from './form-context.ts';

let {
	class: className,
	startAdornment,
	endAdornment,
	hint,
	id,
	inputRef = $bindable(null),
	label,
	labelExtra,
	monospace = false,
	secret = false,
	type,
	width,
	...inputProps
}: TextFieldProps = $props();

const field = useFieldContext<string>();
const fallbackId = $props.id();
const inputId = $derived(id ?? fallbackId);
const controlClass = $derived([
	monospace && 'font-mono',
	width && FIELD_WIDTH_CLASS[width],
]);
</script>

<FieldFrame
	id={inputId}
	{label}
	{labelExtra}
	{hint}
	errors={field.state.meta.errors}
	layout={width ? 'inline' : 'split'}
	class={className}
>
	{#snippet control({ invalid, describedBy })}
		{#if secret && type !== 'password'}
			<ChipInput
				{...inputProps}
				bind:ref={inputRef}
				id={inputId}
				name={field.name}
				concealable
				valueName={typeof label === 'string' ? label : undefined}
				value={field.state.value}
				onblur={field.handleBlur}
				oninput={(event) => field.handleChange(event.currentTarget.value)}
				aria-invalid={invalid || undefined}
				aria-describedby={describedBy ?? inputProps['aria-describedby']}
				class={controlClass}
			/>
		{:else}
			<ChipInput
				{...inputProps}
				bind:ref={inputRef}
				id={inputId}
				name={field.name}
				{type}
				value={field.state.value}
				onblur={field.handleBlur}
				oninput={(event) => field.handleChange(event.currentTarget.value)}
				aria-invalid={invalid || undefined}
				aria-describedby={describedBy ?? inputProps['aria-describedby']}
				error={invalid}
				{startAdornment}
				{endAdornment}
				class={controlClass}
			/>
		{/if}
	{/snippet}
</FieldFrame>
