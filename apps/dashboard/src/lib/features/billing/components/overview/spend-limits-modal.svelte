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
import type { BudgetMode } from '#lib/features/billing/state/budget-draft.svelte.ts';

const BUDGET_MODE_OPTIONS = [
	{ label: 'Warn only', value: 'alert' },
	{ label: 'Pause rentals', value: 'block_new' },
] as const satisfies readonly ChipOption<BudgetMode>[];
</script>

<script lang="ts">
import type { BillingBudget } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { updateBillingBudgetMutationOptions } from '#lib/api/billing/billing.ts';
import { ifMatchHeaders } from '#lib/api/client/api-client.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { BudgetDraft } from '#lib/features/billing/state/budget-draft.svelte.ts';

interface SpendLimitsModalProps {
	budget: () => BillingBudget;
}

let { budget }: SpendLimitsModalProps = $props();

const modal = useModal();

const fieldId = $props.id();
const ids = {
	monthly: `${fieldId}-monthly`,
	warning: `${fieldId}-warning`,
};
const draft = new BudgetDraft(() => budget());
const save = createMutation(() => updateBillingBudgetMutationOptions());
let attempted = $state(false);
const errors = $derived(
	attempted ? draft.errors : { monthly: null, warning: null }
);

modal.guard({
	pending: () => save.isPending,
	dirty: () => draft.dirty,
});

function submit(): void {
	if (!draft.dirty || save.isPending) return;
	attempted = true;
	const body = draft.body();
	if (!body) return;
	save.mutate(
		{ body, headers: ifMatchHeaders(draft.resourceVersion) },
		{
			onSuccess: () => modal.settle(),
		}
	);
}
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

{#snippet percentSuffix()}
	<ChipInputSuffix>%</ChipInputSuffix>
{/snippet}

<ModalHeader>Spend limits</ModalHeader>
<ModalBody>
	<ModalField
		label="Monthly limit"
		for={ids.monthly}
		error={errors.monthly}
		errorId={`${ids.monthly}-error`}
	>
		<ChipInput
			aria-describedby={`${ids.monthly}-error`}
			id={ids.monthly}
			required
			inputmode="decimal"
			bind:value={draft.monthly}
			error={errors.monthly !== null}
			startAdornment={dollarPrefix}
		/>
	</ModalField>
	<ModalField label="When a limit is reached">
		<ChipDropdown
			aria-label="When a limit is reached"
			fullWidth
			options={BUDGET_MODE_OPTIONS}
			value={draft.mode}
			onChange={(mode: BudgetMode) => {
				draft.mode = mode;
			}}
		/>
	</ModalField>
	<ModalField
		label="Warn at"
		for={ids.warning}
		hint="Share of a limit that triggers a warning."
		error={errors.warning}
		errorId={`${ids.warning}-error`}
		hintId={`${ids.warning}-hint`}
	>
		<ChipInput
			aria-describedby={`${ids.warning}-error ${ids.warning}-hint`}
			id={ids.warning}
			required
			inputmode="decimal"
			bind:value={draft.warning}
			error={errors.warning !== null}
			endAdornment={percentSuffix}
		/>
	</ModalField>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			loading={save.isPending}
			variant="primary"
			disabled={!draft.dirty}
			onclick={submit}
		>
			Save
		</Chip>
	{/snippet}
</ModalFooter>
