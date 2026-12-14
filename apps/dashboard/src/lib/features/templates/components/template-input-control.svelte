<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import type { TemplateUserInput } from '#lib/features/templates/lib/template-input-values.ts';

const IMMUTABLE_NOTE = 'Fixed after deployment.';
const LOCKED_NOTE = 'Cannot change after deployment.';
const OPTIONAL_SECRET_PLACEHOLDER = 'Optional';
const KEEP_SECRET_PLACEHOLDER = 'Leave empty to keep the current value';

interface TemplateInputControlProps {
	input: TemplateUserInput;
	disabled?: boolean;
	updating?: boolean;
}

function joinHint(
	...parts: readonly (string | undefined)[]
): string | undefined {
	const text = parts.filter(Boolean).join(' ');
	return text || undefined;
}
</script>

<script lang="ts">
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import { TEMPLATE_INPUT_MUTABILITY } from '@snapflow/schemas/template/enums/template-input-mutability.enum';
import SelectField from '#lib/components/form/select-field.svelte';
import SwitchField from '#lib/components/form/switch-field.svelte';
import TextField from '#lib/components/form/text-field.svelte';
import { enumOptionRequirementText } from '#lib/features/templates/lib/template-resources.ts';

let {
	input,
	disabled = false,
	updating = false,
}: TemplateInputControlProps = $props();

const immutableNote = $derived.by(() => {
	if (input.mutability !== TEMPLATE_INPUT_MUTABILITY.IMMUTABLE) {
		return undefined;
	}
	return updating ? LOCKED_NOTE : IMMUTABLE_NOTE;
});
const hint = $derived(joinHint(input.description, immutableNote));
const secretPlaceholder = $derived.by(() => {
	if (updating) return KEEP_SECRET_PLACEHOLDER;
	return input.kind === TEMPLATE_INPUT_KIND.SECRET && !input.required
		? OPTIONAL_SECRET_PLACEHOLDER
		: undefined;
});
const options = $derived<ChipOption[]>(
	input.kind === TEMPLATE_INPUT_KIND.ENUM
		? input.options.map((option) => ({
				label: option.label,
				value: option.value,
				description: joinHint(
					option.description,
					enumOptionRequirementText(option.requires)
				),
			}))
		: []
);
</script>

{#if input.kind === TEMPLATE_INPUT_KIND.BOOLEAN}
	<SwitchField
		label={input.label}
		description={hint}
		disabled={disabled || input.locked}
	/>
{:else if input.kind === TEMPLATE_INPUT_KIND.ENUM}
	<SelectField label={input.label} {hint} {options} {disabled} />
{:else if input.kind === TEMPLATE_INPUT_KIND.NUMBER}
	<TextField
		label={input.label}
		hint={joinHint(hint, `From ${input.minimum} to ${input.maximum}.`)}
		inputmode="numeric"
		{disabled}
	/>
{:else if input.kind === TEMPLATE_INPUT_KIND.SECRET}
	<TextField
		label={input.label}
		{hint}
		secret
		autocomplete="off"
		placeholder={secretPlaceholder}
		{disabled}
	/>
{:else}
	<TextField label={input.label} {hint} autocomplete="off" {disabled} />
{/if}
