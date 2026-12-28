<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CUSTOM_DURATION_VALUE = '__custom_duration__';
const DEFAULT_CUSTOM_DURATION_MINUTES = '1';
</script>

<script lang="ts">
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { FieldContent } from './field-content.svelte';
import FieldFrame from './field-frame.svelte';
import { useFieldContext } from './form-context.ts';

interface DurationFieldProps {
	disabled?: boolean;
	hint?: FieldContent;
	label: FieldContent;
	minimum?: number;
	options: readonly ChipOption[];
}

let {
	disabled,
	hint,
	label,
	minimum = 0,
	options,
}: DurationFieldProps = $props();

const field = useFieldContext<string>();
const inputId = $props.id();
const customInputId = `${inputId}-custom`;
const unitId = `${inputId}-unit`;
let customSelected = $state(false);
const isCustom = $derived(
	(customSelected && field.state.meta.isDirty) ||
		!options.some(({ value }) => value === field.state.value)
);
const dropdownOptions = $derived([
	...options,
	{ label: 'Custom duration...', value: CUSTOM_DURATION_VALUE },
]);

function selectDuration(value: string) {
	const custom = value === CUSTOM_DURATION_VALUE;
	customSelected = custom;
	field.handleChange(custom ? DEFAULT_CUSTOM_DURATION_MINUTES : value);
}
</script>

<FieldFrame
	id={isCustom ? customInputId : inputId}
	{label}
	{hint}
	errors={field.state.meta.errors}
>
	{#snippet control({ invalid, describedBy, labelId })}
		<div class="flex w-full min-w-0 flex-col gap-2">
			<ChipDropdown
				id={inputId}
				fullWidth
				align="start"
				labelledBy={labelId}
				aria-describedby={describedBy}
				aria-invalid={!isCustom && invalid}
				{disabled}
				options={dropdownOptions}
				value={isCustom ? CUSTOM_DURATION_VALUE : field.state.value}
				onblur={field.handleBlur}
				onChange={selectDuration}
			/>
			{#if isCustom}
				<div class="flex items-center gap-2">
					<ChipInput
						id={customInputId}
						name={field.name}
						type="number"
						inputmode="numeric"
						min={minimum}
						{disabled}
						value={field.state.value}
						onblur={field.handleBlur}
						oninput={(event) => field.handleChange(event.currentTarget.value)}
						aria-describedby={[unitId, describedBy].filter(Boolean).join(' ')}
						aria-invalid={invalid || undefined}
					/>
					<span id={unitId} class="shrink-0 text-(--text-muted) text-sm"
						>minutes</span
					>
				</div>
			{/if}
		</div>
	{/snippet}
</FieldFrame>
