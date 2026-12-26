<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ClassValue } from 'svelte/elements';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { FieldContent } from './field-content.svelte';

export interface SelectFieldProps {
	class?: ClassValue;
	disabled?: boolean;
	hint?: FieldContent;
	id?: string;
	label: FieldContent;
	options: readonly ChipOption[];
	placeholder?: string;
	searchable?: boolean;
	searchPlaceholder?: string;
}
</script>

<script lang="ts">
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import FieldFrame from './field-frame.svelte';
import { useFieldContext } from './form-context.ts';

let {
	class: className,
	disabled,
	hint,
	id,
	label,
	options,
	placeholder,
	searchable,
	searchPlaceholder,
}: SelectFieldProps = $props();

const field = useFieldContext<string>();
const fallbackId = $props.id();
const inputId = $derived(id ?? fallbackId);
</script>

<FieldFrame
	id={inputId}
	{label}
	{hint}
	errors={field.state.meta.errors}
	class={className}
>
	{#snippet control({ invalid, describedBy, labelId })}
		<ChipDropdown
			id={inputId}
			fullWidth
			align="start"
			labelledBy={labelId}
			aria-describedby={describedBy}
			aria-invalid={invalid}
			{disabled}
			{options}
			{placeholder}
			{searchable}
			{searchPlaceholder}
			value={field.state.value}
			onblur={field.handleBlur}
			onChange={field.handleChange}
		/>
	{/snippet}
</FieldFrame>
