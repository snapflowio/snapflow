<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminQuotaIncreaseRequest } from '@snapflow/api-client';
import type { QuotaIncreaseDecision } from '#lib/api/admin/quota-increase-requests.ts';

const Outcome = {
	Approve: 'approve',
	Deny: 'deny',
} as const;

type Outcome = (typeof Outcome)[keyof typeof Outcome];

const CHOOSE_TITLE = 'Review quota request';
const REASON_REQUIRED = 'A reason is required';

const OUTCOME_TITLES = {
	[Outcome.Approve]: 'Approve request',
	[Outcome.Deny]: 'Deny request',
} as const satisfies Record<Outcome, string>;

const OUTCOME_FIELDS = {
	[Outcome.Approve]: {
		label: 'Note',
		placeholder: 'Optional, recorded with the approval',
	},
	[Outcome.Deny]: { label: 'Reason', placeholder: 'Emailed to the requester' },
} as const satisfies Record<Outcome, { label: string; placeholder: string }>;

const DecisionStep = {
	Choose: 'choose',
	Reason: 'reason',
} as const;

type DecisionStep = (typeof DecisionStep)[keyof typeof DecisionStep];

interface QuotaRequestDecisionModalProps {
	request: AdminQuotaIncreaseRequest;
	onDecide: (decision: QuotaIncreaseDecision) => Promise<unknown>;
}
</script>

<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleX from '@lucide/svelte/icons/circle-x';
import { QUOTA_INCREASE_REQUEST_LIMITS } from '@snapflow/schemas/organization/constants/quota-increase-request.constants';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import { requestedLimitsSummary } from '#lib/features/admin/lib/lists/quota-requests-list.ts';

let { request, onDecide }: QuotaRequestDecisionModalProps = $props();

const modal = useModal();
const reasonId = $props.id();
const reasonErrorId = `${reasonId}-error`;
const reasonNoteId = `${reasonId}-note`;
const steps = new ModalSteps<DecisionStep>(DecisionStep.Choose);
let outcome = $state<Outcome>(Outcome.Approve);
let reason = $state('');
let validating = $state(false);
const approving = $derived(outcome === Outcome.Approve);
const reasonError = $derived(
	validating && !approving && !reason.trim() ? REASON_REQUIRED : null
);
const title = $derived(
	steps.current === DecisionStep.Choose ? CHOOSE_TITLE : OUTCOME_TITLES[outcome]
);

modal.guard({ dirty: () => reason.trim().length > 0 });

function choose(next: Outcome): void {
	outcome = next;
	reason = '';
	validating = false;
	steps.go(DecisionStep.Reason);
}

async function submit(): Promise<void> {
	validating = true;
	if (reasonError) return;
	const decision: QuotaIncreaseDecision = approving
		? { request, approve: true, note: reason.trim() }
		: { request, approve: false, reason: reason.trim() };
	const decided = await modal.run(async () => {
		await onDecide(decision);
		return true;
	}, null);
	if (decided) modal.settle();
}
</script>

{#snippet backAction()}
	<Chip disabled={modal.pending} onclick={steps.back}>Back</Chip>
{/snippet}

<ModalHeader back={steps.canGoBack ? steps.back : undefined}
	>{title}</ModalHeader
>
<ModalBody>
	<ModalViewport key={steps.current} direction={steps.direction}>
		{#if steps.current === DecisionStep.Choose}
			<KeyValueList framed={false} label="Request">
				<KeyValueRow
					label="Organization"
					value={request.organizationName ?? request.organizationId}
					align="end"
				/>
				<KeyValueRow
					label="Tier"
					value={`Tier ${request.organizationTier}`}
					align="end"
				/>
				<KeyValueRow
					label="Requested"
					value={requestedLimitsSummary(request)}
					align="end"
				/>
			</KeyValueList>
			<p
				class="wrap-break-word whitespace-pre-line text-(--text-muted) text-sm"
			>
				{request.useCase}
			</p>
			<div class="flex flex-col gap-2">
				<ModalChoice
					icon={CircleCheck}
					title="Approve"
					meta="Raise the custom quota to at least the requested totals."
					onSelect={() => choose(Outcome.Approve)}
				/>
				<ModalChoice
					icon={CircleX}
					title="Deny"
					meta="Keep the current limits and email the reason."
					onSelect={() => choose(Outcome.Deny)}
				/>
			</div>
		{:else}
			<ModalField
				label={approving
					? `${OUTCOME_FIELDS[outcome].label} (optional)`
					: OUTCOME_FIELDS[outcome].label}
				for={reasonId}
				required={!approving}
				error={reasonError}
				errorId={reasonErrorId}
			>
				<ChipInput
					id={reasonId}
					aria-required={!approving}
					aria-describedby={reasonError
						? `${reasonErrorId} ${reasonNoteId}`
						: reasonNoteId}
					placeholder={OUTCOME_FIELDS[outcome].placeholder}
					maxlength={QUOTA_INCREASE_REQUEST_LIMITS.decisionReasonMaximumLength}
					error={reasonError !== null}
					disabled={modal.pending}
					bind:value={reason}
				/>
			</ModalField>
			<p id={reasonNoteId} class="text-(--text-subtle) text-xs">
				The requester is emailed.
			</p>
		{/if}
	</ModalViewport>
</ModalBody>
{#if steps.current === DecisionStep.Choose}
	<ModalFooter />
{:else}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip
				variant={approving ? 'primary' : 'destructive'}
				loading={modal.pending}
				onclick={() => void submit()}
			>
				{approving ? 'Approve' : 'Deny'}
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
