<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface SpendingLimitFieldsProps {
	draft: SignerLimitDraft | SignerScopeDraft;
	totalHint: string;
}
</script>

<script lang="ts">
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import type { SignerLimitDraft } from '#lib/features/billing/state/signer-limit-draft.svelte.ts';
import type { SignerScopeDraft } from '#lib/features/billing/state/signer-scope-draft.svelte.ts';

let { draft, totalHint }: SpendingLimitFieldsProps = $props();

const fieldId = $props.id();
const ids = {
	hourlyCap: `${fieldId}-hourly-cap`,
	spendCap: `${fieldId}-spend-cap`,
	days: `${fieldId}-days`,
};
const errors = $derived({
	hourlyCap: draft.reveal.shown('hourlyCap', draft.errors.hourlyCap),
	spendCap: draft.reveal.shown('spendCap', draft.errors.spendCap),
	days: draft.reveal.shown('days', draft.errors.days),
});
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

{#snippet hourSuffix()}
	<ChipInputSuffix>/h</ChipInputSuffix>
{/snippet}

{#snippet daysSuffix()}
	<ChipInputSuffix>days</ChipInputSuffix>
{/snippet}

<ModalField
	label="Hourly limit"
	for={ids.hourlyCap}
	error={errors.hourlyCap}
	errorId={`${ids.hourlyCap}-error`}
>
	<ChipInput
		aria-describedby={`${ids.hourlyCap}-error`}
		id={ids.hourlyCap}
		error={errors.hourlyCap !== null}
		required
		inputmode="decimal"
		bind:value={draft.hourlyCap}
		startAdornment={dollarPrefix}
		endAdornment={hourSuffix}
	/>
</ModalField>
<ModalField
	label="Total limit"
	for={ids.spendCap}
	hint={totalHint}
	error={errors.spendCap}
	errorId={`${ids.spendCap}-error`}
	hintId={`${ids.spendCap}-hint`}
>
	<ChipInput
		aria-describedby={`${ids.spendCap}-error ${ids.spendCap}-hint`}
		id={ids.spendCap}
		error={errors.spendCap !== null}
		required
		inputmode="decimal"
		bind:value={draft.spendCap}
		startAdornment={dollarPrefix}
	/>
</ModalField>
<ModalField
	label="Valid for"
	for={ids.days}
	error={errors.days}
	errorId={`${ids.days}-error`}
>
	<ChipInput
		aria-describedby={`${ids.days}-error`}
		id={ids.days}
		error={errors.days !== null}
		required
		inputmode="numeric"
		bind:value={draft.days}
		endAdornment={daysSuffix}
	/>
</ModalField>
