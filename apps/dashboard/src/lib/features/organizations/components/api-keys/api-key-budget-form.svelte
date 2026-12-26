<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { ApiKeyBudget } from '@snapflow/api-client';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import {
	apiKeyBudgetQueryKey,
	updateApiKeyBudgetMutationOptions,
} from '#lib/api/organizations/api-keys.ts';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputPrefix from '#lib/components/ui/chip/chip-input-prefix.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { ApiKeyBudgetDraft } from '#lib/features/organizations/state/api-key-budget-draft.svelte.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';

interface ApiKeyBudgetFormProps {
	budget: ApiKeyBudget;
	canEdit: boolean;
}

const SAVE_FAILED = 'Could not save the budget';

let { budget, canEdit }: ApiKeyBudgetFormProps = $props();

const fieldId = $props.id();
const ids = {
	spendLimit: `${fieldId}-spend-limit`,
	maxConcurrent: `${fieldId}-max-concurrent`,
};
const queryClient = useQueryClient();
const modal = useModal();
const draft = new ApiKeyBudgetDraft(() => budget);
const save = createMutation(() => updateApiKeyBudgetMutationOptions());
const spent = $derived(
	budget.computeSpendLimitMicroUsd === null
		? formatUsd(budget.computeSpendMicroUsd)
		: `${formatUsd(budget.computeSpendMicroUsd)} / ${formatUsd(budget.computeSpendLimitMicroUsd)}`
);

modal.guard({ dirty: () => draft.dirty });

async function submit(event: SubmitEvent): Promise<void> {
	event.preventDefault();
	const body = draft.body();
	if (!(canEdit && body)) return;
	const updated = await modal.run(
		() => save.mutateAsync({ path: { apiKeyId: budget.apiKeyId }, body }),
		SAVE_FAILED
	);
	if (!updated) return;
	queryClient.setQueryData(apiKeyBudgetQueryKey(updated.apiKeyId), updated);
	modal.settle();
}
</script>

{#snippet dollarPrefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

<form class="contents" onsubmit={submit}>
	<ModalBody>
		{#if budget.exhausted}
			<Notice
				tone="error"
				title="This key is at its budget"
				info="New sandboxes and deployments it starts are refused, and its running sandboxes stop once the remaining budget would not cover their burn until the next check. Running services keep running."
			/>
		{/if}
		<KeyValueList framed={false} label="Usage">
			<KeyValueRow
				align="end"
				label="Compute, last 30 days"
				info="Counts what this key's sandboxes and services cost while they run. Stopped sandbox disks bill the organization, not this key."
				value={spent}
			/>
			<KeyValueRow
				align="end"
				label="Compute burn"
				value={formatHourlyPrice(budget.computeBurnMicroUsdPerHour)}
			/>
			<KeyValueRow
				align="end"
				label="Running sandboxes"
				value={String(budget.runningSandboxes)}
			/>
		</KeyValueList>
		<ModalField
			label="Spend limit per 30 days (optional)"
			for={ids.spendLimit}
			error={draft.spendLimitError}
			errorId={`${ids.spendLimit}-error`}
		>
			<ChipInput
				id={ids.spendLimit}
				error={draft.spendLimitError !== null}
				aria-invalid={draft.spendLimitError !== null || undefined}
				aria-describedby={draft.spendLimitError
					? `${ids.spendLimit}-error`
					: undefined}
				inputmode="decimal"
				placeholder="No limit"
				disabled={!canEdit}
				bind:value={draft.spendLimit}
				startAdornment={dollarPrefix}
			/>
		</ModalField>
		<ModalField
			label="Sandboxes running at once (optional)"
			for={ids.maxConcurrent}
			error={draft.maxConcurrentError}
			errorId={`${ids.maxConcurrent}-error`}
		>
			<ChipInput
				id={ids.maxConcurrent}
				error={draft.maxConcurrentError !== null}
				aria-invalid={draft.maxConcurrentError !== null || undefined}
				aria-describedby={draft.maxConcurrentError
					? `${ids.maxConcurrent}-error`
					: undefined}
				inputmode="numeric"
				placeholder="No limit"
				disabled={!canEdit}
				bind:value={draft.maxConcurrent}
			/>
		</ModalField>
	</ModalBody>
	{#if canEdit}
		<ModalFooter>
			{#snippet primary()}
				<Chip
					loading={modal.pending}
					type="submit"
					variant="primary"
					disabled={!draft.valid}
				>
					Save
				</Chip>
			{/snippet}
		</ModalFooter>
	{:else}
		<ModalFooter cancelLabel="Close" />
	{/if}
</form>
