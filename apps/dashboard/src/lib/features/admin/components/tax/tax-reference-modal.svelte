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
	AmendTaxFilingReference,
	TaxYearRecipient,
} from '@snapflow/api-client';

const DESCRIPTION =
	'Use this when the receipt ID on record was typed wrong. Nothing is filed again and the return itself stays as it is. The amended receipt ID is stored as a new entry in the filing history with your name and the reason; the entry before it is kept.';

interface TaxReferenceModalProps {
	year: number;
	recipient: TaxYearRecipient;
	onAmend: (amendment: AmendTaxFilingReference) => Promise<unknown>;
}
</script>

<script lang="ts">
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { TAX_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import {
	EMPTY_REFERENCE_AMENDMENT,
	taxRecipientName,
	taxReferenceAmendmentSchema,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';

let { year, recipient, onAmend }: TaxReferenceModalProps = $props();

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: EMPTY_REFERENCE_AMENDMENT,
	validationLogic: revalidateLogic(),
	validators: {
		onDynamic: taxReferenceAmendmentSchema(recipient.filingReference),
	},
	onSubmit: async ({ value }) => {
		const amended = await submitMutation(() =>
			onAmend({
				filingReference: value.filingReference.trim(),
				note: value.note.trim(),
			})
		);
		if (amended) modal.settle();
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

<ModalHeader>
	Amend receipt ID for {taxRecipientName(recipient)}, {year}
</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
			<ModalReviewSection title="On record now">
				<KeyValueRow
					label="IRIS receipt"
					value={recipient.filingReference}
					mono
				/>
			</ModalReviewSection>
			<form.AppField name="filingReference">
				{#snippet children(field)}
					<field.TextField
						label="Right IRIS receipt ID"
						placeholder="Receipt ID or confirmation number"
						maxlength={TAX_PROFILE_LIMITS.FILING_REFERENCE}
					/>
				{/snippet}
			</form.AppField>
			<form.AppField name="note">
				{#snippet children(field)}
					<field.TextareaField
						label="Reason"
						placeholder="Why the recorded receipt ID is wrong"
						maxlength={ADMIN_NOTE_MAX_LENGTH}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton>Amend receipt ID</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
