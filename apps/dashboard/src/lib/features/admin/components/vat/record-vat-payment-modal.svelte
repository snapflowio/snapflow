<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { RecordConsumptionTaxRemittance } from '@snapflow/api-client';

const DESCRIPTION =
	'Record a payment after it was made to the tax authority. It lowers the VAT owed for the quarter and returns that part of the held VAT to the books as paid. The same payment reference is recorded once per quarter. A wrong entry is taken back with Reverse payment and recorded again.';

interface RecordVatPaymentModalProps {
	quarterLabel: string;
	dueMicroUsd: string;
	onRecord: (payment: RecordConsumptionTaxRemittance) => Promise<unknown>;
}
</script>

<script lang="ts">
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { CONSUMPTION_TAX_PAYMENT_REFERENCE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import {
	EMPTY_VAT_PAYMENT,
	recordVatPaymentSchema,
	toRecordVatPayment,
} from '#lib/features/admin/lib/lists/vat-payments-list.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

let { quarterLabel, dueMicroUsd, onRecord }: RecordVatPaymentModalProps =
	$props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_VAT_PAYMENT,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: recordVatPaymentSchema(dueMicroUsd) },
	onSubmit: async ({ value }) => {
		const recorded = await submitMutation(() =>
			onRecord(toRecordVatPayment(value, dueMicroUsd))
		);
		if (recorded) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
}));

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});
</script>

<ModalHeader>Record VAT payment for {quarterLabel}</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
			<form.AppField name="amountUsd">
				{#snippet children(field)}
					<field.TextField
						label="Amount paid (USD)"
						hint={`At most ${formatMicroUsd(dueMicroUsd)} can be recorded for ${quarterLabel}.`}
						placeholder="0.00"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="paymentReference">
				{#snippet children(field)}
					<field.TextField
						label="Payment reference"
						hint="The bank transfer or return reference of the payment."
						maxlength={CONSUMPTION_TAX_PAYMENT_REFERENCE_MAX_LENGTH}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="note">
				{#snippet children(field)}
					<field.TextareaField
						label="Note (optional)"
						maxlength={ADMIN_NOTE_MAX_LENGTH}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Record payment</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
