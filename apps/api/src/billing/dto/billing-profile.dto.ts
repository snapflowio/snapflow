/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BILLING_PROFILE_LIMITS,
	COUNTRY_CODE_LENGTH,
} from '@snapflow/schemas/billing/constants/billing-profile.constants';
import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { requiredText } from '../../common/dto/fields/text.field';
import { isCountryCode } from '../../location/utils/location-constraint.util';
import type { BillingProfile } from '../entities/billing-profile.entity';

const COUNTRY_DESCRIPTION = 'ISO 3166-1 alpha-2 country code';

function displayText(maxLength: number, description: string) {
	return requiredText(maxLength, description, safeDisplayString);
}

function optionalText(maxLength: number, description: string) {
	return displayText(maxLength, `${description}; null or omitted clears it`)
		.nullable()
		.optional();
}

export const updateBillingProfileSchema = contract(
	'UpdateBillingProfile',
	z.strictObject({
		legalName: displayText(
			BILLING_PROFILE_LIMITS.LEGAL_NAME,
			'Legal or company name printed on receipts'
		),
		addressLine1: displayText(
			BILLING_PROFILE_LIMITS.ADDRESS_LINE,
			'Street address'
		),
		addressLine2: optionalText(
			BILLING_PROFILE_LIMITS.ADDRESS_LINE,
			'Apartment, suite or building'
		),
		city: displayText(BILLING_PROFILE_LIMITS.CITY, 'City or town'),
		region: optionalText(
			BILLING_PROFILE_LIMITS.REGION,
			'State, province or region'
		),
		postalCode: optionalText(
			BILLING_PROFILE_LIMITS.POSTAL_CODE,
			'Postal or ZIP code'
		),
		country: z
			.string()
			.length(COUNTRY_CODE_LENGTH)
			.refine(isCountryCode, { message: 'Must be an ISO 3166-1 alpha-2 code' })
			.meta({ description: COUNTRY_DESCRIPTION, example: 'US' }),
		taxId: optionalText(
			BILLING_PROFILE_LIMITS.TAX_ID,
			'Tax or VAT registration number printed on receipts'
		),
	})
);

export type UpdateBillingProfileDto = z.output<
	typeof updateBillingProfileSchema
>;

const billingDetailsFields = z.object({
	legalName: z.string(),
	addressLine1: z.string(),
	addressLine2: z.string().nullable(),
	city: z.string(),
	region: z.string().nullable(),
	postalCode: z.string().nullable(),
	country: z.string().meta({ description: COUNTRY_DESCRIPTION }),
	taxId: z.string().nullable(),
});

export const billingReceiptBillToSchema = contract(
	'BillingReceiptBillTo',
	billingDetailsFields
);

export type BillingReceiptBillToDto = z.input<
	typeof billingReceiptBillToSchema
>;

export const billingProfileSchema = contract(
	'BillingProfile',
	billingDetailsFields.extend({ updatedAt: z.iso.datetime() })
);

export type BillingProfileDto = z.input<typeof billingProfileSchema>;

export function toBillingReceiptBillToDto(
	profile: BillingProfile
): BillingReceiptBillToDto {
	return {
		legalName: profile.legalName,
		addressLine1: profile.addressLine1,
		addressLine2: profile.addressLine2,
		city: profile.city,
		region: profile.region,
		postalCode: profile.postalCode,
		country: profile.country,
		taxId: profile.taxId,
	};
}

export function toBillingProfileDto(
	profile: BillingProfile
): BillingProfileDto {
	return {
		...toBillingReceiptBillToDto(profile),
		updatedAt: profile.updatedAt.toISOString(),
	};
}
