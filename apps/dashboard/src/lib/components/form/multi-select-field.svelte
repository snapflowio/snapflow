<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import FieldFrame from './field-frame.svelte';
import { useFieldContext } from './form-context.ts';
import type { SelectFieldProps } from './select-field.svelte';

interface MultiSelectFieldProps extends SelectFieldProps {
	searchable?: boolean;
	emptyLabel?: string;
}

let {
	class: className,
	disabled,
	emptyLabel,
	hint,
	id,
	label,
	options,
	placeholder,
	searchable = false,
}: MultiSelectFieldProps = $props();

const field = useFieldContext<string[]>();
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
			multiple
			{searchable}
			showAllOption={false}
			allLabel={emptyLabel ?? placeholder}
			fullWidth
			align="start"
			labelledBy={labelId}
			aria-describedby={describedBy}
			aria-invalid={invalid}
			{disabled}
			{options}
			{placeholder}
			value={field.state.value}
			onblur={field.handleBlur}
			onChange={field.handleChange}
		/>
	{/snippet}
</FieldFrame>
