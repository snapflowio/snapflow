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
import {
	BUDGET_WARNING_ERROR,
	type BudgetMode,
} from '#lib/features/billing/state/budget-draft.svelte.ts';

const BUDGET_MODE_OPTIONS = [
	{ label: 'Warn only', value: 'alert' },
	{ label: 'Block new sandboxes', value: 'block_new' },
] as const satisfies readonly ChipOption<BudgetMode>[];
const INVALID_AMOUNT_MESSAGE =
	'Enter the limit as a dollar amount, like 50 or 12.50.';
</script>

<script lang="ts">
import type { BillingBudget } from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { updateBillingBudgetMutationOptions } from '#lib/api/billing/billing.ts';
import { ifMatchHeaders } from '#lib/api/client/api-client.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalError from '#lib/components/ui/chip-modal/chip-modal-error.svelte';
import ChipModalField from '#lib/components/ui/chip-modal/chip-modal-field.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import { BudgetDraft } from '#lib/features/billing/state/budget-draft.svelte.ts';

interface SpendLimitsModalProps {
	open?: boolean;
	budget: BillingBudget;
}

let { open = $bindable(false), budget }: SpendLimitsModalProps = $props();

const fieldId = $props.id();
const ids = {
	monthly: `${fieldId}-monthly`,
	warning: `${fieldId}-warning`,
};
const draft = new BudgetDraft(() => budget);
const save = createMutation(() => updateBillingBudgetMutationOptions());
let failure = $state<string | null>(null);
let warningError = $state<string | null>(null);

watch(
	() => open,
	(isOpen) => {
		if (!isOpen) return;
		draft.discard();
		failure = null;
		warningError = null;
	}
);

function close(): void {
	if (save.isPending) return;
	open = false;
}

function submit(event: SubmitEvent): void {
	event.preventDefault();
	if (!draft.dirty || save.isPending) return;
	warningError =
		draft.warningBasisPoints() === null ? BUDGET_WARNING_ERROR : null;
	const body = draft.body();
	if (!body) {
		failure = warningError ? null : INVALID_AMOUNT_MESSAGE;
		return;
	}
	save.mutate(
		{ body, headers: ifMatchHeaders(draft.resourceVersion) },
		{
			onSuccess: () => {
				open = false;
			},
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

<ChipModal
	bind:open
	dismissDisabled={save.isPending}
	srTitle="Spend limits"
	onsubmit={submit}
>
	<ChipModalHeader onClose={close} closeDisabled={save.isPending}>
		Spend limits
	</ChipModalHeader>
	<ChipModalBody>
		<ChipModalField label="Monthly limit" for={ids.monthly}>
			<ChipInput
				id={ids.monthly}
				required
				inputmode="decimal"
				bind:value={draft.monthly}
				startAdornment={dollarPrefix}
			/>
		</ChipModalField>
		<ChipModalField label="When a limit is reached">
			<ChipDropdown
				aria-label="When a limit is reached"
				fullWidth
				options={BUDGET_MODE_OPTIONS}
				value={draft.mode}
				onChange={(mode: BudgetMode) => {
					draft.mode = mode;
				}}
			/>
		</ChipModalField>
		<ChipModalField
			label="Warn at"
			for={ids.warning}
			hint="Share of a limit that triggers a warning."
			error={warningError}
		>
			<ChipInput
				id={ids.warning}
				required
				inputmode="decimal"
				bind:value={draft.warning}
				endAdornment={percentSuffix}
			/>
		</ChipModalField>
		<ChipModalError message={failure} />
	</ChipModalBody>
	<ChipModalFooter onCancel={close} cancelDisabled={save.isPending}>
		{#snippet primaryAction()}
			<Chip
				loading={save.isPending}
				type="submit"
				variant="primary"
				disabled={!draft.dirty || save.isPending}
			>
				Save
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>
