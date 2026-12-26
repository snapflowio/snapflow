<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CUSTOM_CRON_VALUE = '__custom_cron__';
const CRON_PLACEHOLDER = '0 3 * * *';

interface CronFieldProps {
	label: string;
	timeZone: string;
}
</script>

<script lang="ts">
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import Label from '#lib/components/ui/label.svelte';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { CRON_OPTIONS, upcomingCronRun } from '#lib/utils/cron.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import FieldError from './field-error.svelte';
import { firstFieldError } from './field-errors.ts';
import {
	FIELD_HINT_CLASS,
	fieldClass,
	fieldLabelClass,
} from './field-layout.ts';
import { useFieldContext } from './form-context.ts';

let { label, timeZone }: CronFieldProps = $props();

const field = useFieldContext<string>();
const inputId = $props.id();
const customInputId = `${inputId}-custom`;
const labelId = `${inputId}-label`;
const errorId = `${inputId}-error`;
const hintId = `${inputId}-hint`;
const hasError = $derived(Boolean(firstFieldError(field.state.meta.errors)));
let customSelected = $state(false);
const isCustom = $derived(
	customSelected ||
		(field.state.value !== '' &&
			!CRON_OPTIONS.some(({ value }) => value === field.state.value))
);
const nextRun = $derived(
	upcomingCronRun(field.state.value, timeZone, new Date(minuteClock.now))
);
const describedBy = $derived.by(() => {
	if (hasError) return errorId;
	return nextRun ? hintId : undefined;
});
const options = [
	...CRON_OPTIONS,
	{ label: 'Custom schedule...', value: CUSTOM_CRON_VALUE },
];

function select(value: string): void {
	customSelected = value === CUSTOM_CRON_VALUE;
	if (!customSelected) field.handleChange(value);
}

const wrapperClass = fieldClass();
</script>

<div class={wrapperClass}>
	<Label
		id={labelId}
		for={isCustom ? customInputId : inputId}
		class={fieldLabelClass(hasError)}
	>
		{label}
	</Label>
	<ChipDropdown
		id={inputId}
		fullWidth
		align="start"
		labelledBy={labelId}
		aria-describedby={describedBy}
		aria-invalid={!isCustom && hasError}
		{options}
		placeholder="Choose a schedule"
		value={isCustom ? CUSTOM_CRON_VALUE : field.state.value}
		onblur={field.handleBlur}
		onChange={select}
	/>
	{#if isCustom}
		<ChipInput
			id={customInputId}
			name={field.name}
			class="font-mono"
			placeholder={CRON_PLACEHOLDER}
			autocomplete="off"
			value={field.state.value}
			onblur={field.handleBlur}
			oninput={(event) => field.handleChange(event.currentTarget.value)}
			aria-label="Cron expression"
			aria-describedby={describedBy}
			aria-invalid={hasError || undefined}
			error={hasError}
		/>
	{/if}
	{#if nextRun && !hasError}
		<p id={hintId} class={FIELD_HINT_CLASS}>
			Next run {formatDateTime(nextRun)}
		</p>
	{/if}
	<FieldError id={errorId} errors={field.state.meta.errors} />
</div>
