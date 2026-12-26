/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BillingProfile,
	type BillingTaxEvidence,
	type ConsumptionTax,
	CustomerType,
	type UpdateBillingProfile,
	VatIdStatus,
} from '@snapflow/api-client';
import {
	BILLING_PROFILE_LIMITS,
	COUNTRY_CODE_LENGTH,
} from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { TAX_RATE_BASIS_POINTS_SCALE } from '@snapflow/schemas/billing/constants/consumption-tax.constants';
import * as z from 'zod';
import { countryName } from '#lib/features/locations/lib/countries.ts';
import { formatBasisPointsPercent, formatDateTime } from '#lib/utils/format.ts';

export const CUSTOMER_TYPE_LABELS = {
	[CustomerType.Consumer]: 'Consumer',
	[CustomerType.Business]: 'Business',
} as const satisfies Record<CustomerType, string>;

export const CUSTOMER_TYPE_DESCRIPTIONS = {
	[CustomerType.Consumer]: 'Personal use',
	[CustomerType.Business]: 'Use for a trade, business or profession',
} as const satisfies Record<CustomerType, string>;

const VAT_ID_STATUS_LABELS = {
	[VatIdStatus.NotApplicable]: null,
	[VatIdStatus.Valid]: 'confirmed by the VAT register',
	[VatIdStatus.Pending]: 'check pending, VAT is charged until it is confirmed',
	[VatIdStatus.Rejected]: 'not known to the VAT register, VAT is charged',
} as const satisfies Record<VatIdStatus, string | null>;

export function consumptionTaxLabel(tax: ConsumptionTax): string {
	return `VAT ${formatBasisPointsPercent(tax.rateBasisPoints)} (${tax.country})`;
}

const TAX_SCALE = BigInt(TAX_RATE_BASIS_POINTS_SCALE);
const HALF_DIVISOR = 2n;

export function grossMicroUsd(
	netMicroUsd: string,
	tax: ConsumptionTax
): string {
	const net = BigInt(netMicroUsd);
	const vat =
		(net * BigInt(tax.rateBasisPoints) + TAX_SCALE / HALF_DIVISOR) / TAX_SCALE;
	return (net + vat).toString();
}

export function taxIdLine(
	profile: Pick<BillingProfile, 'taxId' | 'vatIdStatus'>
): string | null {
	if (!profile.taxId) return null;
	const status = VAT_ID_STATUS_LABELS[profile.vatIdStatus];
	return status
		? `Tax ID ${profile.taxId} (${status})`
		: `Tax ID ${profile.taxId}`;
}

function optionalText(label: string, maxLength: number) {
	return z
		.string()
		.trim()
		.max(maxLength, `${label} must be ${maxLength} characters or fewer`);
}

export const billingProfileSchema = z
	.object({
		customerType: z.enum(CustomerType),
		legalName: optionalText('Legal name', BILLING_PROFILE_LIMITS.LEGAL_NAME),
		addressLine1: optionalText('Address', BILLING_PROFILE_LIMITS.ADDRESS_LINE),
		addressLine2: optionalText(
			'Address line 2',
			BILLING_PROFILE_LIMITS.ADDRESS_LINE
		),
		city: optionalText('City', BILLING_PROFILE_LIMITS.CITY),
		region: optionalText('State or region', BILLING_PROFILE_LIMITS.REGION),
		postalCode: optionalText('Postal code', BILLING_PROFILE_LIMITS.POSTAL_CODE),
		country: z.string().length(COUNTRY_CODE_LENGTH, 'Select a country'),
		taxId: optionalText('Tax ID', BILLING_PROFILE_LIMITS.TAX_ID),
	})
	.superRefine((values, context) => {
		if (
			values.customerType === CustomerType.Business &&
			values.legalName.length === 0
		) {
			context.addIssue({
				code: 'custom',
				path: ['legalName'],
				message: 'Legal name is required for a business',
			});
		}
	});

export type BillingProfileValues = z.input<typeof billingProfileSchema>;

export function billingProfileValues(
	profile: BillingProfile | null
): BillingProfileValues {
	return {
		customerType: profile?.customerType ?? CustomerType.Consumer,
		legalName: profile?.legalName ?? '',
		addressLine1: profile?.addressLine1 ?? '',
		addressLine2: profile?.addressLine2 ?? '',
		city: profile?.city ?? '',
		region: profile?.region ?? '',
		postalCode: profile?.postalCode ?? '',
		country: profile?.country ?? '',
		taxId: profile?.taxId ?? '',
	};
}

function emptyAsNull(value: string): string | null {
	const trimmed = value.trim();
	return trimmed.length > 0 ? trimmed : null;
}

export function billingProfileBody(
	values: BillingProfileValues
): UpdateBillingProfile {
	const business = values.customerType === CustomerType.Business;
	return {
		customerType: values.customerType,
		legalName: emptyAsNull(values.legalName),
		addressLine1: emptyAsNull(values.addressLine1),
		addressLine2: emptyAsNull(values.addressLine2),
		city: emptyAsNull(values.city),
		region: emptyAsNull(values.region),
		postalCode: emptyAsNull(values.postalCode),
		country: values.country,
		taxId: business ? emptyAsNull(values.taxId) : null,
	};
}

export function taxEvidenceLines(evidence: BillingTaxEvidence): string[] {
	return [
		`${CUSTOMER_TYPE_LABELS[evidence.customerType]} in ${countryName(evidence.country)}`,
		evidence.ipCountry &&
			`Declared from a browser in ${countryName(evidence.ipCountry)}`,
		taxIdLine(evidence),
		evidence.vatIdValidationName &&
			`Registered to ${evidence.vatIdValidationName}`,
		evidence.vatIdConfirmedAt &&
			`VAT number last confirmed ${formatDateTime(evidence.vatIdConfirmedAt)}`,
	].filter((line): line is string => Boolean(line));
}

export function billingProfileLines(profile: BillingProfile): string[] {
	return [
		profile.addressLine1,
		profile.addressLine2,
		[profile.postalCode, profile.city, profile.region]
			.filter(Boolean)
			.join(' '),
		countryName(profile.country),
	].filter((line): line is string => Boolean(line));
}
