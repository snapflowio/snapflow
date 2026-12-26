<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	AccountSuspensionReason,
	type AdminOrganization,
	type SuspendAccount,
} from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import * as z from 'zod';

const REASON_OPTIONS = [
	{ label: 'Suspected fraud', value: AccountSuspensionReason.Fraud },
	{
		label: 'Suspected unauthorized use',
		value: AccountSuspensionReason.UnauthorizedUse,
	},
];

const paymentSuspensionSchema = z.object({
	reason: z.enum(AccountSuspensionReason),
	note: z
		.string()
		.trim()
		.min(1, 'Say what the review found')
		.max(ADMIN_NOTE_MAX_LENGTH),
});

const EMPTY_SUSPENSION: SuspendAccount = {
	reason: AccountSuspensionReason.Fraud,
	note: '',
};

interface SuspendPaymentsModalProps {
	organization: AdminOrganization;
	onSuspend: (suspension: SuspendAccount) => Promise<unknown>;
}
</script>

<script lang="ts">
import { PUBLIC_PRICING } from '@snapflow/schemas/billing/constants/public-pricing.constants';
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
import { pluralize } from '#lib/utils/text.ts';

let { organization, onSuspend }: SuspendPaymentsModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_SUSPENSION,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: paymentSuspensionSchema },
	onSubmit: async ({ value }) => {
		const submitted = await submitMutation(() =>
			onSuspend(paymentSuspensionSchema.parse(value))
		);
		if (submitted) modal.settle();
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

<ModalHeader>Suspend payments</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">
				<span class="text-(--text-error)"
					>Stops everything
					<strong class="font-medium">{organization.name}</strong>
					rents and blocks payments from its team wallet for
					{pluralize(PUBLIC_PRICING.FRAUD_SUSPENSION_DAYS, 'day')}.</span
				>
				Owners, admins and billing admins get an email. The escrow allows this
				once per team wallet. You get a batch file; the escrow is suspended when
				the compliance Safe executes it.
			</p>
			<form.AppField name="reason">
				{#snippet children(field)}
					<field.SelectField label="Reason" options={REASON_OPTIONS} />
				{/snippet}
			</form.AppField>
			<form.AppField name="note">
				{#snippet children(field)}
					<field.TextareaField
						label="What the review found"
						placeholder="Recorded in the audit log, not shown to the customer"
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton variant="destructive"
					>Suspend payments</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
