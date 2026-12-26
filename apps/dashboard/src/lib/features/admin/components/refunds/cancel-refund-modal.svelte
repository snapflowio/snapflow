<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	CancelCustomerRefund,
	CustomerRefund,
} from '@snapflow/api-client';

const DESCRIPTION =
	'Cancelling returns what this refund took back from hosts with their next postings. The Safe batch of this refund must never be executed afterwards, so say what happened to it.';
const PROPOSAL_HINT =
	'Snapflow only produces the batch file and cannot see what was proposed on the Safe. Look at the queue of the treasury Safe if you are not sure.';
const NONCE_HINT =
	'The nonce is shown next to the transaction in the queue of the treasury Safe.';
const NEVER_PROPOSED_TITLE = 'Delete the batch file';
const NEVER_PROPOSED_DESCRIPTION =
	'Make sure nobody proposes the downloaded batch later. If it is still paid after the cancel, Snapflow books the refund as paid again and raises an alert.';
const PROPOSED_TITLE = 'Reject the batch on the Safe first';
const PROPOSED_DESCRIPTION =
	'Create a rejection for this nonce on the treasury Safe and execute it. Once the Safe has moved past the nonce, the batch can never be executed and the cancel goes through.';
const PENDING_TITLE = 'The batch can still be executed';
const PENDING_DESCRIPTION =
	'The treasury Safe has not passed this nonce yet, so the refund was not cancelled. Reject the batch on the Safe first, or wait until the Safe has executed something else with this nonce, then cancel again.';

interface CancelRefundModalProps {
	refund: CustomerRefund;
	onCancel: (cancellation: CancelCustomerRefund) => Promise<unknown>;
}
</script>

<script lang="ts">
import { ApiErrorCode } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	cancelRefundSchema,
	EMPTY_REFUND_CANCELLATION,
	REFUND_REASON_LABEL,
	SAFE_BATCH_PROPOSAL_OPTIONS,
	SafeBatchProposal,
	toCancelCustomerRefund,
} from '#lib/features/admin/lib/lists/refunds-list.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

let { refund, onCancel }: CancelRefundModalProps = $props();

const modal = useModal();
let pendingNonce = $state<string | null>(null);

const form = createAppForm(() => ({
	defaultValues: EMPTY_REFUND_CANCELLATION,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: cancelRefundSchema },
	onSubmit: async ({ value }) => {
		pendingNonce = null;
		try {
			await onCancel(toCancelCustomerRefund(value));
		} catch (error) {
			if (
				SnapflowError.fromUnknown(error).code ===
				ApiErrorCode.CustomerRefundBatchPending
			) {
				pendingNonce = value.safeNonce.trim();
			}
			return;
		}
		modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
	proposal: state.values.proposal,
	safeNonce: state.values.safeNonce,
}));
const proposed = $derived(
	status.current.proposal === SafeBatchProposal.Proposed
);
const stillPending = $derived(
	proposed &&
		pendingNonce !== null &&
		pendingNonce === status.current.safeNonce.trim()
);

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader>Cancel refund</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
			<ModalReviewSection title="Refund">
				<KeyValueRow
					label="Amount"
					value={formatMicroUsd(refund.amountMicroUsd)}
				/>
				<KeyValueRow
					label="Reason"
					value={REFUND_REASON_LABEL[refund.reason]}
				/>
				<KeyValueRow label="Organization" value={refund.organizationId} mono />
			</ModalReviewSection>
			<form.AppField name="proposal">
				{#snippet children(field)}
					<field.SelectField
						label="Was a Safe batch proposed for this refund?"
						placeholder="Choose an answer"
						options={SAFE_BATCH_PROPOSAL_OPTIONS}
						hint={PROPOSAL_HINT}
					/>
				{/snippet}
			</form.AppField>
			{#if proposed}
				<form.AppField name="safeNonce">
					{#snippet children(field)}
						<field.TextField
							label="Safe nonce of the batch"
							placeholder="For example 42"
							inputmode="numeric"
							hint={NONCE_HINT}
						/>
					{/snippet}
				</form.AppField>
				{#if stillPending}
					<Notice
						tone="warning"
						title={PENDING_TITLE}
						description={PENDING_DESCRIPTION}
					/>
				{:else}
					<Notice
						tone="info"
						title={PROPOSED_TITLE}
						description={PROPOSED_DESCRIPTION}
					/>
				{/if}
			{:else if status.current.proposal === SafeBatchProposal.NeverProposed}
				<Notice
					tone="info"
					title={NEVER_PROPOSED_TITLE}
					description={NEVER_PROPOSED_DESCRIPTION}
				/>
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton variant="destructive">
					Cancel refund
				</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
