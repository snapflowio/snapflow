<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ClassValue } from 'svelte/elements';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Label from '#lib/components/ui/label.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import type { FieldContent } from './field-content.svelte';
import FieldContentView from './field-content.svelte';
import FieldError from './field-error.svelte';
import { firstFieldError } from './field-errors.ts';
import { FIELD_HINT_CLASS, fieldClass } from './field-layout.ts';
import { hasFieldRows } from './field-rows.ts';
import { useFieldContext } from './form-context.ts';

interface SwitchFieldProps {
	class?: ClassValue;
	description?: FieldContent;
	disabled?: boolean;
	id?: string;
	label: FieldContent;
}

let {
	class: className,
	description,
	disabled,
	id,
	label,
}: SwitchFieldProps = $props();

const field = useFieldContext<boolean>();
const fallbackId = $props.id();
const inputId = $derived(id ?? fallbackId);
const errorId = $derived(`${inputId}-error`);
const descriptionId = $derived(`${inputId}-description`);
const errorMessage = $derived(firstFieldError(field.state.meta.errors));
const describedBy = $derived.by(() => {
	if (errorMessage) return errorId;
	if (description) return descriptionId;
	return undefined;
});

const rows = hasFieldRows();
const wrapperClass = fieldClass();
</script>

{#snippet control()}
	<Switch
		id={inputId}
		name={field.name}
		bind:checked={() => field.state.value, field.handleChange}
		{disabled}
		onblur={field.handleBlur}
		aria-describedby={describedBy}
		aria-invalid={Boolean(errorMessage) || undefined}
	/>
{/snippet}

{#if rows}
	<SettingsRow
		for={inputId}
		{label}
		{description}
		{descriptionId}
		{errorId}
		error={errorMessage}
		layout="toggle"
		class={className}
	>
		{@render control()}
	</SettingsRow>
{:else}
	<div class={[wrapperClass, className]}>
		<Label
			for={inputId}
			class={[
				'flex items-center justify-between gap-4',
				disabled ? 'cursor-not-allowed' : 'cursor-pointer',
			]}
		>
			<div class="flex min-w-0 flex-col gap-1">
				<span class="font-medium text-(--text-primary) text-sm leading-none"
					><FieldContentView content={label} /></span
				>
				{#if description}
					<p id={descriptionId} class={FIELD_HINT_CLASS}>
						<FieldContentView content={description} />
					</p>
				{/if}
			</div>
			{@render control()}
		</Label>
		<FieldError id={errorId} errors={field.state.meta.errors} />
	</div>
{/if}
