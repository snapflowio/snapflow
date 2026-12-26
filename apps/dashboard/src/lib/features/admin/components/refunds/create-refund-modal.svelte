<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { CreateCustomerRefund } from '@snapflow/api-client';

const DESCRIPTION =
	'The host part comes from the locked earnings of the hosts that supplied the charges, the rest from free margin. Goodwill takes nothing from hosts.';

interface CreateRefundModalProps {
	onCreate: (refund: CreateCustomerRefund) => Promise<unknown>;
}
</script>

<script lang="ts">
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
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
	createRefundSchema,
	EMPTY_REFUND,
	REFUND_REASON_OPTIONS,
	REFUND_REMEDY_OPTIONS,
	toCreateCustomerRefund,
} from '#lib/features/admin/lib/lists/refunds-list.ts';

let { onCreate }: CreateRefundModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_REFUND,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: createRefundSchema },
	onSubmit: async ({ value }) => {
		const created = await submitMutation(() =>
			onCreate(toCreateCustomerRefund(value))
		);
		if (created) modal.settle();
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

<ModalHeader>Create refund</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
			<form.AppField name="organizationId">
				{#snippet children(field)}
					<field.TextField label="Organization ID" monospace />
				{/snippet}
			</form.AppField>
			<form.AppField name="chargeIds">
				{#snippet children(field)}
					<field.TextareaField
						label="Charges (optional)"
						hint="One charge ID per line. Leave empty to refund an amount only."
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="amountUsd">
				{#snippet children(field)}
					<field.TextField
						label="Amount in USD (optional)"
						hint="Leave empty to refund the full price of the charges."
						placeholder="0.00"
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="reason">
				{#snippet children(field)}
					<field.SelectField label="Reason" options={REFUND_REASON_OPTIONS} />
				{/snippet}
			</form.AppField>
			<form.AppField name="remedy">
				{#snippet children(field)}
					<field.SelectField label="Remedy" options={REFUND_REMEDY_OPTIONS} />
				{/snippet}
			</form.AppField>
			<form.AppField name="note">
				{#snippet children(field)}
					<field.TextareaField label="Note" maxlength={ADMIN_NOTE_MAX_LENGTH} />
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Create refund</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
