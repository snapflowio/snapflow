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
import { customerTypeSchema } from '../enums/customer-type.enum';
import { vatIdStatusSchema } from '../enums/vat-id-status.enum';

const COUNTRY_DESCRIPTION = 'ISO 3166-1 alpha-2 country code';

function optionalText(maxLength: number, description: string) {
	return requiredText(
		maxLength,
		`${description}; null or omitted clears it`,
		safeDisplayString
	)
		.nullable()
		.optional();
}

const countryCode = z
	.string()
	.length(COUNTRY_CODE_LENGTH)
	.refine(isCountryCode, { error: 'Must be an ISO 3166-1 alpha-2 code' });

export const updateBillingProfileSchema = contract(
	'UpdateBillingProfile',
	z.strictObject({
		customerType: customerTypeSchema,
		legalName: optionalText(
			BILLING_PROFILE_LIMITS.LEGAL_NAME,
			'Legal or company name printed on receipts; required for a business, optional for a consumer'
		),
		addressLine1: optionalText(
			BILLING_PROFILE_LIMITS.ADDRESS_LINE,
			'Street address'
		),
		addressLine2: optionalText(
			BILLING_PROFILE_LIMITS.ADDRESS_LINE,
			'Apartment, suite or building'
		),
		city: optionalText(BILLING_PROFILE_LIMITS.CITY, 'City or town'),
		region: optionalText(
			BILLING_PROFILE_LIMITS.REGION,
			'State, province or region'
		),
		postalCode: optionalText(
			BILLING_PROFILE_LIMITS.POSTAL_CODE,
			'Postal or ZIP code'
		),
		country: countryCode.meta({
			description: `${COUNTRY_DESCRIPTION} where the customer lives or is established`,
			example: 'US',
		}),
		taxId: optionalText(
			BILLING_PROFILE_LIMITS.TAX_ID,
			'Tax or VAT registration number of a business, printed on receipts; an EU VAT number is checked in VIES and a UK VAT number with HMRC'
		),
	})
);

export type UpdateBillingProfileDto = z.output<
	typeof updateBillingProfileSchema
>;

const billingDetailsFields = z.object({
	customerType: customerTypeSchema,
	legalName: z.string().nullable(),
	addressLine1: z.string().nullable(),
	addressLine2: z.string().nullable(),
	city: z.string().nullable(),
	region: z.string().nullable(),
	postalCode: z.string().nullable(),
	country: z.string().meta({ description: COUNTRY_DESCRIPTION }),
	taxId: z.string().nullable(),
});

export const billingReceiptBillToSchema = contract(
	'BillingReceiptBillTo',
	billingDetailsFields.extend({
		reverseCharge: z.boolean().meta({
			description:
				'Whether charges of the receipt month carried no VAT because the customer was a business with a VAT number confirmed in VIES or by HMRC when they were charged, so the customer accounts for the VAT on them',
		}),
	})
);

export type BillingReceiptBillToDto = z.input<
	typeof billingReceiptBillToSchema
>;

const consumptionTaxSchema = contract(
	'ConsumptionTax',
	z.object({
		country: z.string().meta({ description: COUNTRY_DESCRIPTION }),
		rateBasisPoints: z.int().nonnegative().meta({
			description:
				'VAT rate Snapflow adds to every charge, in basis points of the price (2000 is 20%)',
		}),
	})
);

export const billingProfileSchema = contract(
	'BillingProfile',
	billingDetailsFields.extend({
		taxId: z.string().nullable().meta({
			description:
				'The tax ID in full for members who manage billing; masked to its last characters for everyone else',
		}),
		vatIdStatus: vatIdStatusSchema,
		vatIdValidatedAt: z.iso.datetime().nullable(),
		consumerProtection: z.boolean().meta({
			description:
				'Whether EU, EEA, UK or Swiss consumer law applies: the customer is a consumer living there, so prices include VAT, immediate performance is requested before the first funding or deploy, and the withdrawal right applies',
		}),
		consumptionTax: consumptionTaxSchema.nullable().meta({
			description:
				'The VAT added to every charge; null when no VAT is charged (outside the EU and UK, or reverse charged)',
		}),
		declaredAt: z.iso.datetime().meta({
			description: 'When the customer type and country were last declared',
		}),
		updatedAt: z.iso.datetime(),
	})
);

export type BillingProfileDto = z.input<typeof billingProfileSchema>;

export const billingTaxEvidenceSchema = contract(
	'BillingTaxEvidence',
	z.object({
		id: z.uuid(),
		recordedAt: z.iso.datetime().meta({
			description:
				'When these tax details started to apply; they applied until the next newer entry was recorded',
		}),
		customerType: customerTypeSchema,
		country: z.string().meta({
			description: `${COUNTRY_DESCRIPTION} the customer declared`,
		}),
		ipCountry: z
			.string()
			.nullable()
			.meta({
				description: `${COUNTRY_DESCRIPTION} of the signed-in browser that made the declaration; null when it could not be located`,
			}),
		declaredAt: z.iso.datetime().meta({
			description: 'When the customer type and country were declared',
		}),
		taxId: z.string().nullable().meta({
			description:
				'The tax ID in full for members who manage billing; masked to its last characters for everyone else',
		}),
		vatIdStatus: vatIdStatusSchema,
		vatIdValidationName: z.string().nullable().meta({
			description:
				'The name the VAT register returned for the number; null when the register gave none or the number is not confirmed',
		}),
		vatIdConfirmedAt: z.iso.datetime().nullable().meta({
			description: 'When the VAT register last confirmed the number',
		}),
	})
);

export type BillingTaxEvidenceDto = z.input<typeof billingTaxEvidenceSchema>;

export type ConsumptionTaxDto = z.input<typeof consumptionTaxSchema>;
