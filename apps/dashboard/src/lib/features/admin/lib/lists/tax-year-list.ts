/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import {
	type FileTaxCorrection,
	InformationReturn,
	type TaxCorrectionPreview,
	TaxFilingKind,
	TaxFilingStatus,
	type TaxFormRecord,
	type TaxReturnFacts,
	type TaxReturnFiling,
	type TaxYearRecipient,
	type TaxYearSummary,
} from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import {
	FIRST_TAX_YEAR,
	TAX_PROFILE_LIMITS,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import * as z from 'zod';
import type { TaxReturnKind } from '#lib/api/admin/tax.ts';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ResourceSortState } from '#lib/components/resource/table/resource-table-sort.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { TAX_FORM_KIND_LABELS } from '#lib/features/tax/lib/tax-profile.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { formatUsdCents } from '#lib/utils/usd.ts';

export const INFORMATION_RETURN_LABEL = {
	[InformationReturn.None]: 'Not reportable',
	[InformationReturn.Nec]: 'Form 1099-NEC',
	[InformationReturn.Misc]: 'Form 1099-MISC',
} as const satisfies Record<InformationReturn, string>;

export const TAX_RETURN_KINDS = [
	InformationReturn.Nec,
	InformationReturn.Misc,
] as const satisfies readonly TaxReturnKind[];

export const TAX_FILING_STATUS_LABEL = {
	[TaxFilingStatus.None]: 'Not due',
	[TaxFilingStatus.Ready]: 'Ready to file',
	[TaxFilingStatus.Filed]: 'Filed',
	[TaxFilingStatus.Corrected]: 'Corrected',
} as const satisfies Record<TaxFilingStatus, string>;

export const TAX_FILING_STATUS_STATE = {
	[TaxFilingStatus.None]: 'idle',
	[TaxFilingStatus.Ready]: 'pending',
	[TaxFilingStatus.Filed]: 'resolved',
	[TaxFilingStatus.Corrected]: 'resolved',
} as const satisfies Record<TaxFilingStatus, string>;

export const TAX_FILING_STATUS_OPTIONS = Object.values(TaxFilingStatus).map(
	(status) => ({ label: TAX_FILING_STATUS_LABEL[status], value: status })
);

export const INFORMATION_RETURN_OPTIONS = Object.values(InformationReturn).map(
	(kind) => ({ label: INFORMATION_RETURN_LABEL[kind], value: kind })
);

export const TaxCopyDelivery = {
	Electronic: 'electronic',
	Paper: 'paper',
} as const;

export type TaxCopyDelivery =
	(typeof TaxCopyDelivery)[keyof typeof TaxCopyDelivery];

export const TAX_COPY_DELIVERY_LABEL = {
	[TaxCopyDelivery.Electronic]: 'Electronic',
	[TaxCopyDelivery.Paper]: 'Paper by mail',
} as const satisfies Record<TaxCopyDelivery, string>;

export const TAX_COPY_DELIVERY_OPTIONS = Object.values(TaxCopyDelivery).map(
	(delivery) => ({ label: TAX_COPY_DELIVERY_LABEL[delivery], value: delivery })
);

export function taxCopyDelivery(recipient: TaxYearRecipient): TaxCopyDelivery {
	return recipient.electronicDelivery
		? TaxCopyDelivery.Electronic
		: TaxCopyDelivery.Paper;
}

export const NO_LEGAL_NAME = 'No name on file';

export function taxRecipientName(recipient: TaxYearRecipient): string {
	return recipient.legalName ?? NO_LEGAL_NAME;
}

export function taxYearClosed(
	summary: Pick<TaxYearSummary, 'recipients'>
): boolean {
	return (
		summary.recipients.length > 0 &&
		summary.recipients.every((recipient) => recipient.closed)
	);
}

export function taxFilingRecorded(recipient: TaxYearRecipient): boolean {
	return (
		recipient.filingStatus === TaxFilingStatus.Filed ||
		recipient.filingStatus === TaxFilingStatus.Corrected
	);
}

export function taxReturnReady(recipient: TaxYearRecipient): boolean {
	return recipient.filingStatus === TaxFilingStatus.Ready;
}

const RECEIPT_REQUIRED = 'Enter the IRIS receipt ID';
const AMENDMENT_NOTE_REQUIRED = 'Say why the recorded receipt ID is wrong';
const RECEIPT_UNCHANGED = 'This is the receipt ID already on record';
const RECEIPT_FIELD = 'filingReference';
const VOID_RECEIPT_REQUIRED =
	'Enter the IRIS receipt ID of the correction that set the filed return to zero';
const VOID_RECEIPT_SAME =
	'The zero correction and the new return have two different receipt IDs';
const VOID_RECEIPT_FIELD = 'voidFilingReference';

const receiptField = z
	.string()
	.trim()
	.min(1, RECEIPT_REQUIRED)
	.max(TAX_PROFILE_LIMITS.FILING_REFERENCE);

export function taxCorrectionSchema(filed: TaxReturnKind) {
	return z
		.object({
			informationReturn: z.enum(TAX_RETURN_KINDS),
			filingReference: receiptField,
			voidFilingReference: z
				.string()
				.trim()
				.max(TAX_PROFILE_LIMITS.FILING_REFERENCE),
		})
		.refine(
			({ informationReturn, voidFilingReference }) =>
				informationReturn === filed || voidFilingReference.length > 0,
			{ message: VOID_RECEIPT_REQUIRED, path: [VOID_RECEIPT_FIELD] }
		)
		.refine(
			({ informationReturn, filingReference, voidFilingReference }) =>
				informationReturn === filed || voidFilingReference !== filingReference,
			{ message: VOID_RECEIPT_SAME, path: [VOID_RECEIPT_FIELD] }
		);
}

export type TaxCorrectionValues = z.input<
	ReturnType<typeof taxCorrectionSchema>
>;

export function filedReturnKind(recipient: TaxYearRecipient): TaxReturnKind {
	return recipient.informationReturn === InformationReturn.Nec
		? InformationReturn.Nec
		: InformationReturn.Misc;
}

export function toFileTaxCorrection(
	values: TaxCorrectionValues,
	preview: Pick<TaxCorrectionPreview, 'corrects' | 'digest'>
): FileTaxCorrection {
	return {
		digest: preview.digest,
		filingReference: values.filingReference.trim(),
		...(values.informationReturn === preview.corrects.informationReturn
			? {}
			: {
					informationReturn: values.informationReturn,
					voidFilingReference: values.voidFilingReference.trim(),
				}),
	};
}

export function taxReferenceAmendmentSchema(recorded: string | null) {
	return z
		.object({
			filingReference: receiptField,
			note: z
				.string()
				.trim()
				.min(1, AMENDMENT_NOTE_REQUIRED)
				.max(ADMIN_NOTE_MAX_LENGTH),
		})
		.refine(({ filingReference }) => filingReference !== recorded, {
			message: RECEIPT_UNCHANGED,
			path: [RECEIPT_FIELD],
		});
}

export type TaxReferenceAmendmentValues = z.input<
	ReturnType<typeof taxReferenceAmendmentSchema>
>;

export const EMPTY_REFERENCE_AMENDMENT: TaxReferenceAmendmentValues = {
	filingReference: '',
	note: '',
};

export const TAX_FILING_KIND_LABEL = {
	[TaxFilingKind.Original]: 'Original return',
	[TaxFilingKind.Correction]: 'Corrected return',
	[TaxFilingKind.Replacement]: 'New return on the right form',
	[TaxFilingKind.ReferenceAmendment]: 'Receipt ID amended',
} as const satisfies Record<TaxFilingKind, string>;

export function taxFormTitle(
	form: Pick<TaxFormRecord, 'formKind' | 'current' | 'invalidatedAt'>
): string {
	const label = TAX_FORM_KIND_LABELS[form.formKind];
	if (form.invalidatedAt !== null) return `${label}, marked invalid`;
	return form.current ? `${label}, on file now` : `${label}, replaced`;
}

export const NO_TAXPAYER_ID = 'None on file';
export const NO_ADDRESS = 'No address on file';

const TAX_RETURN_FACT_LABEL = {
	informationReturn: 'Form',
	reportableMicroUsd: 'Amount',
	legalName: 'Name',
	businessName: 'Business name',
	address: 'Address',
	taxpayerId: 'Taxpayer ID',
} as const satisfies Record<keyof TaxReturnFacts, string>;

const TAX_RETURN_FACT_EMPTY: Partial<Record<keyof TaxReturnFacts, string>> = {
	legalName: NO_LEGAL_NAME,
	address: NO_ADDRESS,
	taxpayerId: NO_TAXPAYER_ID,
};

const TAX_RETURN_FACT_KEYS = Object.keys(
	TAX_RETURN_FACT_LABEL
) as (keyof TaxReturnFacts)[];

export interface TaxReturnFactRow {
	key: keyof TaxReturnFacts;
	label: string;
	value: string | null;
	before: string | null;
	empty: string | undefined;
	changed: boolean;
	mono: boolean;
}

function factText(facts: TaxReturnFacts, key: keyof TaxReturnFacts) {
	if (key === 'informationReturn') {
		return INFORMATION_RETURN_LABEL[facts.informationReturn];
	}
	if (key === 'reportableMicroUsd') {
		return formatUsdCents(facts.reportableMicroUsd);
	}
	return facts[key];
}

export function taxReturnFactRows(
	facts: TaxReturnFacts,
	previous: TaxReturnFacts | null,
	taxpayerIdChanged = false
): TaxReturnFactRow[] {
	return TAX_RETURN_FACT_KEYS.map((key) => {
		const value = factText(facts, key);
		const before = previous === null ? null : factText(previous, key);
		return {
			key,
			label: TAX_RETURN_FACT_LABEL[key],
			value,
			before,
			empty: TAX_RETURN_FACT_EMPTY[key],
			changed:
				previous !== null &&
				(value !== before || (key === 'taxpayerId' && taxpayerIdChanged)),
			mono: key === 'taxpayerId',
		};
	});
}

export function supersededFiling(
	filings: readonly TaxReturnFiling[],
	filing: TaxReturnFiling
): TaxReturnFiling | null {
	return filings.find(({ id }) => id === filing.correctsFilingId) ?? null;
}

export const TAX_RETURN_KIND_OPTIONS = TAX_RETURN_KINDS.map((kind) => ({
	label: INFORMATION_RETURN_LABEL[kind],
	value: kind,
}));

const FIRST_PART = 1;

export function fileParts(count: number): readonly number[] {
	return Array.from({ length: count }, (_, index) => index + FIRST_PART);
}

export function taxYearOptions(
	now: Date
): readonly { label: string; value: string }[] {
	const latest = Math.max(now.getFullYear(), FIRST_TAX_YEAR);
	return Array.from({ length: latest - FIRST_TAX_YEAR + 1 }, (_, index) => {
		const year = String(latest - index);
		return { label: year, value: year };
	});
}

export function selectedTaxYear(param: string, now: Date): number {
	const latest = Math.max(now.getFullYear(), FIRST_TAX_YEAR);
	const year = Number(param);
	return Number.isInteger(year) && year >= FIRST_TAX_YEAR && year <= latest
		? year
		: Math.max(latest - 1, FIRST_TAX_YEAR);
}

export const TAX_YEAR_SORT_OPTIONS = [
	{ id: 'name', label: 'Name' },
	{ id: 'amount', label: 'Amount' },
] as const;

export const TAX_YEAR_DEFAULT_SORT: ResourceSortState = {
	column: 'name',
	direction: 'asc',
};

export const TAX_YEAR_SORT_ACCESSORS: ResourceListSortAccessors<
	TaxYearRecipient,
	SortColumn<typeof TAX_YEAR_SORT_OPTIONS>
> = {
	name: (recipient) => taxRecipientName(recipient).toLowerCase(),
	amount: (recipient) => BigInt(recipient.reportableMicroUsd),
};

export const TAX_YEAR_FILTER_KEYS = ['status', 'kind', 'delivery'] as const;

export const taxYearSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['name', 'amount']),
	year: z.string().catch(''),
	status: searchParamArray(z.enum(TaxFilingStatus)).catch([]),
	kind: searchParamArray(z.enum(InformationReturn)).catch([]),
	delivery: searchParamArray(z.enum(TaxCopyDelivery)).catch([]),
});
