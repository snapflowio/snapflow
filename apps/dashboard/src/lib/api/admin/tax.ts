/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import {
	type AmendTaxFilingReference,
	adminAmendTaxFilingReference,
	adminDownloadTaxForm,
	adminDownloadTaxPaperCopies,
	adminDownloadTaxRecipientCopy,
	adminExportTaxCorrection,
	adminExportTaxYear,
	adminFileTaxCorrection,
	adminFileTaxYear,
	adminInvalidateTaxProfile,
	adminRetakeTaxYearForm,
	adminUpdateTaxFiling,
	type FileTaxCorrection,
	type FileTaxYear,
	type UpdateTaxFiling,
} from '@snapflow/api-client';
import {
	adminGetTaxYearOptions,
	adminGetTaxYearQueryKey,
	adminListTaxFormsOptions,
	adminListTaxFormsQueryKey,
	adminPreviewTaxCorrectionOptions,
} from '@snapflow/api-client/svelte-query';
import {
	FIRST_TAX_YEAR,
	TAX_EXPORT_DIGEST_HEADER,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { mutationOptions } from '@tanstack/svelte-query';
import { downloadFetch } from '#lib/api/client/api-client.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import { attachmentFilename } from '#lib/utils/download-file.ts';
import { countLabel } from '#lib/utils/format.ts';

export type TaxReturnKind = FileTaxYear['informationReturn'];

export interface TaxYearFile {
	year: number;
	informationReturn: TaxReturnKind;
	part: number;
}

export interface TaxPaperCopies {
	year: number;
	part: number;
}

export interface TaxRecipientRef {
	year: number;
	organizationId: string;
}

export interface TaxFormRef {
	organizationId: string;
	formId: string;
}

export interface FileTaxYearInput {
	year: number;
	body: FileTaxYear;
}

export interface UpdateTaxFilingInput extends TaxRecipientRef {
	body: UpdateTaxFiling;
}

export interface FileTaxCorrectionInput extends TaxRecipientRef {
	body: FileTaxCorrection;
}

export interface TaxCorrectionRef extends TaxRecipientRef {
	informationReturn: TaxReturnKind;
}

export interface AmendTaxFilingReferenceInput extends TaxRecipientRef {
	body: AmendTaxFilingReference;
}

const TAX_YEAR_KEYS = [
	operationQueryKey(
		adminGetTaxYearQueryKey({ path: { year: FIRST_TAX_YEAR } })
	),
];

const TAX_FORMS_KEY = operationQueryKey(
	adminListTaxFormsQueryKey({ path: { organizationId: '' } })
);

const EXPORT_FILENAME_PREFIX = 'form-1099-';
const TAX_FORM_FILENAME_PREFIX = 'tax-form-';
const PAPER_COPIES_FILENAME_PREFIX = 'form-1099-paper-copies-';
const RECIPIENT_COPY_FILENAME_PREFIX = 'form-1099-recipient-';
const CORRECTION_FILENAME_PREFIX = 'form-1099-correction-';
const CSV_EXTENSION = '.csv';
const PDF_EXTENSION = '.pdf';

const MISSING_DIGEST_MESSAGE =
	'The export did not say which returns the file holds';

export function adminTaxYearQueryOptions(year: number) {
	return adminGetTaxYearOptions({ path: { year } });
}

export function exportTaxYearMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ year, informationReturn, part }: TaxYearFile) => {
			const { data, response } = await adminExportTaxYear({
				path: { year },
				query: { informationReturn, part },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			const digest = response.headers.get(TAX_EXPORT_DIGEST_HEADER);
			if (digest === null) {
				throw new Error(MISSING_DIGEST_MESSAGE);
			}
			return {
				data,
				digest,
				filename: attachmentFilename(
					response,
					`${EXPORT_FILENAME_PREFIX}${informationReturn}-${year}-${part}${CSV_EXTENSION}`
				),
			};
		},
		gcTime: 0,
		meta: { failure: 'Failed to export the tax year' },
	});
}

export function taxCorrectionPreviewQueryOptions({
	year,
	organizationId,
	informationReturn,
}: TaxCorrectionRef) {
	return {
		...adminPreviewTaxCorrectionOptions({
			path: { year, organizationId },
			query: { informationReturn },
		}),
		staleTime: 0,
		gcTime: 0,
	};
}

export function exportTaxCorrectionMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			year,
			organizationId,
			informationReturn,
		}: TaxCorrectionRef) => {
			const { data, response } = await adminExportTaxCorrection({
				path: { year, organizationId },
				query: { informationReturn },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			const digest = response.headers.get(TAX_EXPORT_DIGEST_HEADER);
			if (digest === null) {
				throw new Error(MISSING_DIGEST_MESSAGE);
			}
			return {
				data,
				digest,
				filename: attachmentFilename(
					response,
					`${CORRECTION_FILENAME_PREFIX}${informationReturn}-${year}${CSV_EXTENSION}`
				),
			};
		},
		gcTime: 0,
		meta: { failure: 'Failed to download the corrected return' },
	});
}

export function taxPaperCopiesMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ year, part }: TaxPaperCopies) => {
			const { data, response } = await adminDownloadTaxPaperCopies({
				path: { year },
				query: { part },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			return {
				data,
				filename: attachmentFilename(
					response,
					`${PAPER_COPIES_FILENAME_PREFIX}${year}-${part}${PDF_EXTENSION}`
				),
			};
		},
		gcTime: 0,
		meta: { failure: 'Failed to download the paper copies' },
	});
}

export function adminTaxRecipientCopyMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ year, organizationId }: TaxRecipientRef) => {
			const { data, response } = await adminDownloadTaxRecipientCopy({
				path: { year, organizationId },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			return {
				data,
				filename: attachmentFilename(
					response,
					`${RECIPIENT_COPY_FILENAME_PREFIX}${year}${PDF_EXTENSION}`
				),
			};
		},
		gcTime: 0,
		meta: { failure: 'Failed to download the Form 1099' },
	});
}

export function adminTaxFormsQueryOptions(organizationId: string) {
	return adminListTaxFormsOptions({ path: { organizationId } });
}

export function adminTaxFormDocumentMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ organizationId, formId }: TaxFormRef) => {
			const { data, response } = await adminDownloadTaxForm({
				path: { organizationId, formId },
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			return {
				data,
				filename: attachmentFilename(
					response,
					`${TAX_FORM_FILENAME_PREFIX}${formId}${PDF_EXTENSION}`
				),
			};
		},
		gcTime: 0,
		meta: { failure: 'Failed to download the tax form' },
	});
}

export function fileTaxYearMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ year, body }: FileTaxYearInput) =>
			(await adminFileTaxYear({ path: { year }, body })).data,
		meta: {
			success: ({ filed }) => `${countLabel(filed, 'return')} marked filed`,
			failure: 'Failed to mark the file as filed',
			invalidates: TAX_YEAR_KEYS,
		},
	});
}

export function updateTaxFilingMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ year, organizationId, body }: UpdateTaxFilingInput) =>
			(await adminUpdateTaxFiling({ path: { year, organizationId }, body }))
				.data,
		meta: {
			success: 'Return updated',
			failure: 'Failed to update the return',
			invalidates: TAX_YEAR_KEYS,
		},
	});
}

export function fileTaxCorrectionMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			year,
			organizationId,
			body,
		}: FileTaxCorrectionInput) =>
			(await adminFileTaxCorrection({ path: { year, organizationId }, body }))
				.data,
		meta: {
			success: 'Correction recorded',
			failure: 'Failed to record the correction',
			invalidates: TAX_YEAR_KEYS,
		},
	});
}

export function amendTaxFilingReferenceMutationOptions() {
	return mutationOptions({
		mutationFn: async ({
			year,
			organizationId,
			body,
		}: AmendTaxFilingReferenceInput) =>
			(
				await adminAmendTaxFilingReference({
					path: { year, organizationId },
					body,
				})
			).data,
		meta: {
			success: 'Receipt ID amended',
			failure: 'Failed to amend the receipt ID',
			invalidates: TAX_YEAR_KEYS,
		},
	});
}

export function retakeTaxYearFormMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ year, organizationId }: TaxRecipientRef) => {
			await adminRetakeTaxYearForm({ path: { year, organizationId } });
		},
		meta: {
			success: 'Tax form taken over into the year',
			failure: 'Failed to take over the tax form',
			invalidates: TAX_YEAR_KEYS,
		},
	});
}

export function invalidateTaxProfileMutationOptions() {
	return mutationOptions({
		mutationFn: async (organizationId: string) => {
			await adminInvalidateTaxProfile({ path: { organizationId } });
		},
		meta: {
			success: 'Tax form marked invalid',
			failure: 'Failed to mark the tax form invalid',
			invalidates: [...TAX_YEAR_KEYS, TAX_FORMS_KEY],
		},
	});
}
