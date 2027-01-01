<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { FileTaxCorrection, TaxYearRecipient } from '@snapflow/api-client';

const DESCRIPTION =
	'A filed return is final. The corrected return below is worked out again from the earnings posted and reduced in the year and from the tax form the host has on file now. Enter it as a correction in the IRIS Taxpayer Portal (Submitted Forms, then Correct on the filed return), then record the receipt ID here. It is stored as a new filing that points at the one it corrects; the filed one stays as it was.';
const KIND_HINT =
	'Change this only when the return was filed on the wrong form.';
const FORM_CHANGE_TITLE = 'A new form takes two filings in IRIS';
const FORM_CHANGE_DESCRIPTION =
	'First correct the filed return to a zero amount on its old form (Submitted Forms, then Correct). Then file the return below as a new original on the new form; the CSV can be uploaded for that. Record both receipt IDs here. The host gets the new form and a corrected copy of the old one that shows zero.';
const UNCHANGED_TITLE = 'Nothing to correct';
const UNCHANGED_DESCRIPTION =
	'The earnings of the year and the tax form on file give the same return as the one filed. For a new name, address or taxpayer ID the host signs a new tax form first. For a wrongly typed receipt ID use "Amend receipt ID".';
const PAPER_COPY_TITLE = 'Mail the corrected recipient copy';
const PAPER_COPY_DESCRIPTION =
	'This host gets the recipient copy on paper. After recording the correction, download the recipient copy and mail it. A corrected return is marked CORRECTED; after a change of form the file holds the new form and the corrected old one.';
const DOWNLOAD_HINT =
	'One-record CSV with the full taxpayer ID, in the layout of the year export. IRIS takes corrections in the portal only, so use it to key the values in.';
const PREVIEW_RESOURCE = 'the corrected return';

interface TaxCorrectionModalProps {
	year: number;
	recipient: TaxYearRecipient;
	onFile: (correction: FileTaxCorrection) => Promise<unknown>;
}
</script>

<script lang="ts">
import {
	TAX_PROFILE_LIMITS,
	TAX_YEAR_CHANGED_ERROR_CODE,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	exportTaxCorrectionMutationOptions,
	taxCorrectionPreviewQueryOptions,
} from '#lib/api/admin/tax.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import TaxFilingHistory from '#lib/features/admin/components/tax/tax-filing-history.svelte';
import TaxReturnFactsSection from '#lib/features/admin/components/tax/tax-return-facts-section.svelte';
import {
	filedReturnKind,
	TAX_RETURN_KIND_OPTIONS,
	type TaxCorrectionValues,
	taxCorrectionSchema,
	taxRecipientName,
	toFileTaxCorrection,
} from '#lib/features/admin/lib/lists/tax-year-list.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import Download from '~icons/keyline-icons/download-two-tone';

let { year, recipient, onFile }: TaxCorrectionModalProps = $props();

const defaults: TaxCorrectionValues = $derived({
	informationReturn: filedReturnKind(recipient),
	filingReference: '',
	voidFilingReference: '',
});

const modal = useModal();
const form = createAppForm(() => ({
	defaultValues: defaults,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: taxCorrectionSchema(filedReturnKind(recipient)) },
	onSubmit: async ({ value }) => {
		const shown = preview.data;
		if (!shown?.changed) return;
		try {
			await onFile(toFileTaxCorrection(value, shown));
		} catch (error) {
			if (
				SnapflowError.fromUnknown(error).code === TAX_YEAR_CHANGED_ERROR_CODE
			) {
				void preview.refetch();
			}
			return;
		}
		modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
	informationReturn: state.values.informationReturn,
}));
const corrected = $derived({
	year,
	organizationId: recipient.organizationId,
	informationReturn: status.current.informationReturn,
});
const preview = createQuery(() => taxCorrectionPreviewQueryOptions(corrected));
const exporting = createMutation(() => exportTaxCorrectionMutationOptions());

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});

function download(): void {
	void submitMutation(async () => {
		const { data, filename, digest } = await exporting.mutateAsync(corrected);
		downloadFile(data, filename);
		if (digest !== preview.data?.digest) await preview.refetch();
	});
}
</script>

<ModalHeader>
	File correction for {taxRecipientName(recipient)}, {year}
</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="wrap-break-word text-(--text-muted) text-sm">{DESCRIPTION}</p>
			<TaxFilingHistory filings={recipient.filings} />
			<form.AppField name="informationReturn">
				{#snippet children(field)}
					<field.SelectField
						label="Corrected form"
						options={TAX_RETURN_KIND_OPTIONS}
						hint={KIND_HINT}
					/>
				{/snippet}
			</form.AppField>
			{#if preview.data}
				{#if preview.data.changed}
					<TaxReturnFactsSection
						title="Corrected return to file"
						facts={preview.data.corrected}
						previous={preview.data.corrects}
						taxpayerIdChanged={preview.data.taxpayerIdChanged}
					/>
					<SettingsRow
						label="Corrected return file"
						description={DOWNLOAD_HINT}
						layout="inline"
					>
						<Chip
							size="compact"
							leftIcon={Download}
							loading={exporting.isPending}
							onclick={download}
						>
							Download CSV
						</Chip>
					</SettingsRow>
					{#if !preview.data.electronicDelivery}
						<Notice
							tone="info"
							title={PAPER_COPY_TITLE}
							description={PAPER_COPY_DESCRIPTION}
						/>
					{/if}
					{#if preview.data.formChanged}
						<Notice
							tone="warning"
							title={FORM_CHANGE_TITLE}
							description={FORM_CHANGE_DESCRIPTION}
						/>
						<form.AppField name="voidFilingReference">
							{#snippet children(field)}
								<field.TextField
									label="IRIS receipt ID of the zero correction"
									placeholder="Receipt ID or confirmation number"
									maxlength={TAX_PROFILE_LIMITS.FILING_REFERENCE}
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="filingReference">
						{#snippet children(field)}
							<field.TextField
								label={preview.data.formChanged
									? 'IRIS receipt ID of the new return'
									: 'IRIS receipt ID of the correction'}
								placeholder="Receipt ID or confirmation number"
								maxlength={TAX_PROFILE_LIMITS.FILING_REFERENCE}
							/>
						{/snippet}
					</form.AppField>
				{:else}
					<Notice
						tone="info"
						title={UNCHANGED_TITLE}
						description={UNCHANGED_DESCRIPTION}
					/>
				{/if}
			{:else if preview.isError}
				<FeedbackState
					variant="inline"
					tone="error"
					resource={PREVIEW_RESOURCE}
					retrying={preview.isFetching}
					onRetry={() => void preview.refetch()}
				/>
			{:else}
				<Skeleton class="h-9" repeat={SKELETON_SECTION_ROWS} fade />
			{/if}
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton disabled={!preview.data?.changed}>
					File correction
				</form.SubmitButton>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
