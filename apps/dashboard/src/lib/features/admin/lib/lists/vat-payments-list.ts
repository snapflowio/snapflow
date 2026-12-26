/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	ConsumptionTaxRemittance,
	ConsumptionTaxRemittances,
	ConsumptionTaxReport,
	RecordConsumptionTaxRemittance,
} from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import { CONSUMPTION_TAX_PAYMENT_REFERENCE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ResourceSortState } from '#lib/components/resource/table/resource-table-sort.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { countryLabel } from '#lib/features/admin/lib/billing-country.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { formatBasisPointsPercent, formatDate } from '#lib/utils/format.ts';
import { pluralize } from '#lib/utils/text.ts';
import { formatMicroUsd, usdInputToMicroUsd } from '#lib/utils/usd.ts';

const MONTHS_PER_QUARTER = 3;
const QUARTERS_PER_YEAR = 4;
const VAT_QUARTERS_SHOWN = 12;

function endedVatQuarters(now: Date): readonly ChipOption<string>[] {
	const current =
		now.getUTCFullYear() * QUARTERS_PER_YEAR +
		Math.floor(now.getUTCMonth() / MONTHS_PER_QUARTER);
	return Array.from({ length: VAT_QUARTERS_SHOWN }, (_, index) => {
		const ended = current - 1 - index;
		const year = Math.floor(ended / QUARTERS_PER_YEAR);
		const quarter = (ended % QUARTERS_PER_YEAR) + 1;
		return { label: `Q${quarter} ${year}`, value: `${year}-Q${quarter}` };
	});
}

export function vatQuarterOptions(now: Date): readonly ChipOption<string>[] {
	return endedVatQuarters(now);
}

export function selectedVatQuarter(
	param: string,
	options: readonly ChipOption<string>[]
): ChipOption<string> {
	const [latest] = options;
	if (!latest) throw new Error('No VAT quarter has ended');
	return options.find((option) => option.value === param) ?? latest;
}

export const VAT_PAYMENT_SORT_OPTIONS = [
	{ id: 'recorded', label: 'Recorded' },
	{ id: 'amount', label: 'Amount' },
] as const;

export const VAT_PAYMENT_DEFAULT_SORT: ResourceSortState = {
	column: 'recorded',
	direction: 'desc',
};

export const VAT_PAYMENT_SORT_ACCESSORS: ResourceListSortAccessors<
	ConsumptionTaxRemittance,
	SortColumn<typeof VAT_PAYMENT_SORT_OPTIONS>
> = {
	recorded: (payment) => payment.createdAt,
	amount: (payment) => BigInt(payment.amountMicroUsd),
};

export const vatPaymentsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['recorded', 'amount']),
	quarter: z.string().catch(''),
});

const AMOUNT_INVALID = 'Enter the amount paid in USD, for example 120.50';
const REFERENCE_REQUIRED = 'A payment reference is required';

export interface RecordVatPaymentValues {
	amountUsd: string;
	paymentReference: string;
	note: string;
}

export const EMPTY_VAT_PAYMENT: RecordVatPaymentValues = {
	amountUsd: '',
	paymentReference: '',
	note: '',
};

function paidMicroUsd(amountUsd: string): bigint | null {
	const microUsd = usdInputToMicroUsd(amountUsd);
	return microUsd === null ? null : BigInt(microUsd);
}

export function recordVatPaymentSchema(dueMicroUsd: string) {
	const due = BigInt(dueMicroUsd);
	return z.object({
		amountUsd: z
			.string()
			.refine((value) => {
				const paid = paidMicroUsd(value);
				return paid !== null && paid > 0n;
			}, AMOUNT_INVALID)
			.refine(
				(value) => (paidMicroUsd(value) ?? 0n) <= due,
				`At most ${formatMicroUsd(dueMicroUsd)} can be recorded for this return`
			),
		paymentReference: z
			.string()
			.trim()
			.min(1, REFERENCE_REQUIRED)
			.max(CONSUMPTION_TAX_PAYMENT_REFERENCE_MAX_LENGTH),
		note: z.string().trim().max(ADMIN_NOTE_MAX_LENGTH),
	});
}

export function toRecordVatPayment(
	values: RecordVatPaymentValues,
	dueMicroUsd: string
): RecordConsumptionTaxRemittance {
	const { amountUsd, paymentReference, note } =
		recordVatPaymentSchema(dueMicroUsd).parse(values);
	const paid = paidMicroUsd(amountUsd);
	if (paid === null) throw new Error(AMOUNT_INVALID);
	return {
		amountMicroUsd: paid.toString(),
		paymentReference,
		...(note ? { note } : {}),
	};
}

export const VatPaymentState = {
	Recorded: 'recorded',
	Reversed: 'reversed',
	Reversal: 'reversal',
} as const;

export type VatPaymentState =
	(typeof VatPaymentState)[keyof typeof VatPaymentState];

export const VAT_PAYMENT_STATE_LABEL = {
	[VatPaymentState.Recorded]: 'Recorded',
	[VatPaymentState.Reversed]: 'Reversed',
	[VatPaymentState.Reversal]: 'Reversal',
} as const satisfies Record<VatPaymentState, string>;

export const VAT_PAYMENT_BADGE_STATE = {
	[VatPaymentState.Recorded]: 'resolved',
	[VatPaymentState.Reversed]: 'cancelled',
	[VatPaymentState.Reversal]: 'cancelled',
} as const satisfies Record<VatPaymentState, string>;

export function vatPaymentState(
	payment: ConsumptionTaxRemittance
): VatPaymentState {
	if (payment.reversesRemittanceId !== null) return VatPaymentState.Reversal;
	return payment.reversedByRemittanceId === null
		? VatPaymentState.Recorded
		: VatPaymentState.Reversed;
}

export function vatPaymentReversible(
	payment: ConsumptionTaxRemittance
): boolean {
	return vatPaymentState(payment) === VatPaymentState.Recorded;
}

export function vatPaymentSignedMicroUsd(
	payment: ConsumptionTaxRemittance
): string {
	return payment.reversesRemittanceId === null
		? payment.amountMicroUsd
		: (-BigInt(payment.amountMicroUsd)).toString();
}

export const VAT_RETURN_UNFILED = 'File the return of this quarter first';
export const VAT_NOTHING_DUE = 'Nothing can be recorded for this quarter';

export function vatRecordBlockedReason(
	quarter: ConsumptionTaxRemittances | undefined
): string | undefined {
	if (quarter === undefined) return;
	if (quarter.filedAt === null) return VAT_RETURN_UNFILED;
	return BigInt(quarter.dueMicroUsd) > 0n ? undefined : VAT_NOTHING_DUE;
}

export function vatFilingLabel(filedAt: string | null): string {
	return filedAt === null
		? 'Not filed, figures provisional'
		: `Filed ${formatDate(filedAt)}`;
}

export interface VatReturnLine {
	id: string;
	label: string;
	value: string;
}

function rateLabel(country: string, rateBasisPoints: number): string {
	return `${countryLabel(country)} at ${formatBasisPointsPercent(rateBasisPoints)}`;
}

export function vatReturnTaxedLines(
	report: ConsumptionTaxReport
): VatReturnLine[] {
	return report.taxed.map((line) => ({
		id: `${line.country}:${line.rateBasisPoints}`,
		label: rateLabel(line.country, line.rateBasisPoints),
		value: `${formatMicroUsd(line.taxMicroUsd)} VAT on ${formatMicroUsd(line.netMicroUsd)} from ${pluralize(line.customers, 'customer')}`,
	}));
}

export function vatReturnCorrectionLines(
	report: ConsumptionTaxReport
): VatReturnLine[] {
	return report.corrections.map((line) => ({
		id: `${line.period}:${line.country}:${line.rateBasisPoints}`,
		label: `${line.period}, ${rateLabel(line.country, line.rateBasisPoints)}`,
		value: `${formatMicroUsd(line.taxMicroUsd)} VAT on ${formatMicroUsd(line.netMicroUsd)}`,
	}));
}

export function vatReturnUntaxedLines(
	report: ConsumptionTaxReport
): VatReturnLine[] {
	return report.untaxedConsumers.map((line) => ({
		id: `${line.country}:${line.region ?? ''}`,
		label: line.region
			? `${countryLabel(line.country)}, ${line.region}`
			: countryLabel(line.country),
		value: formatMicroUsd(line.netMicroUsd),
	}));
}
