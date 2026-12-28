/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import * as z from 'zod';
import { COUNTRY_CODE_LENGTH } from '../../billing/constants/billing-profile.constants';
import { safeDisplayString } from '../../common/fields/string.field';
import {
	EARLIEST_DATE_OF_BIRTH,
	TAX_PROFILE_LIMITS,
	TIN_PATTERN,
	UNITED_STATES_COUNTRY,
	US_STATE_CODES,
	US_ZIP_CODE_PATTERN,
} from '../constants/tax-profile.constants';
import {
	foreignTaxClassificationSchema,
	usTaxClassificationSchema,
} from '../enums/tax-classification.enum';
import { TaxFormKind } from '../enums/tax-form-kind.enum';
import {
	TinType,
	US_TIN_TYPES,
	type UsTinType,
	usTinTypeSchema,
} from '../enums/tin-type.enum';

const US_STATES: ReadonlySet<string> = new Set(US_STATE_CODES);

const US_TIN_PATTERN: Readonly<Record<UsTinType, RegExp>> = {
	[TinType.SSN]: TIN_PATTERN.SSN,
	[TinType.EIN]: TIN_PATTERN.EIN,
	[TinType.ITIN]: TIN_PATTERN.ITIN,
};

const text = (label: string, maxLength: number, description: string) =>
	safeDisplayString
		.min(1, `${label} is required`)
		.max(maxLength, `${label} must be ${maxLength} characters or fewer`)
		.meta({ description });

const optionalText = (label: string, maxLength: number, description: string) =>
	text(label, maxLength, description).nullable().optional();

const countryCode = z.string().length(COUNTRY_CODE_LENGTH, 'Select a country');

const foreignCountryCode = countryCode.refine(
	(code) => code !== UNITED_STATES_COUNTRY,
	{ error: 'Choose a country other than the United States' }
);

const addressShape = {
	addressLine1: text(
		'Address',
		TAX_PROFILE_LIMITS.ADDRESS_LINE,
		'Street address'
	),
	addressLine2: optionalText(
		'Address line 2',
		TAX_PROFILE_LIMITS.ADDRESS_LINE,
		'Apartment, suite or building'
	),
	city: text('City', TAX_PROFILE_LIMITS.CITY, 'City or town'),
	region: optionalText(
		'State or region',
		TAX_PROFILE_LIMITS.REGION,
		'State, province or region'
	),
	postalCode: optionalText(
		'Postal code',
		TAX_PROFILE_LIMITS.POSTAL_CODE,
		'Postal or ZIP code'
	),
};

const signatureShape = {
	signerName: text(
		'Signature',
		TAX_PROFILE_LIMITS.NAME,
		'The signer types their full name as the electronic signature'
	),
	signerCapacity: optionalText(
		'Capacity',
		TAX_PROFILE_LIMITS.SIGNER_CAPACITY,
		'The capacity in which the signer acts for the person or entity on line 1, such as director; omitted when signing for themselves'
	),
	perjuryCertified: z.literal(true, 'Confirm the certification to sign').meta({
		description:
			'The signer certifies the certification text of the form revision under penalties of perjury',
	}),
	electronicDeliveryConsent: z.boolean().meta({
		description:
			'The signer consents to receive the Form 1099 recipient copy electronically; without it a paper copy is mailed',
	}),
};

const capacityShape = {
	capacityCertified: z
		.literal(true, 'Confirm you can sign for the name on line 1')
		.meta({
			description:
				'The signer certifies they have the capacity to sign for the person or entity on line 1',
		}),
};

const usTinShape = {
	tinType: usTinTypeSchema,
	tin: z.string().trim().meta({
		description:
			'The taxpayer identification number; stored encrypted and never returned',
	}),
};

const foreignTinShape = {
	foreignTin: z
		.string()
		.trim()
		.max(
			TAX_PROFILE_LIMITS.FOREIGN_TIN,
			`Foreign tax ID must be ${TAX_PROFILE_LIMITS.FOREIGN_TIN} characters or fewer`
		)
		.regex(
			TIN_PATTERN.FOREIGN,
			`Use at least ${TAX_PROFILE_LIMITS.FOREIGN_TIN_MINIMUM} letters, digits, spaces, dots, slashes or dashes`
		)
		.nullable()
		.optional()
		.meta({
			description:
				'Foreign tax identifying number in the country of residence; stored encrypted and never returned',
		}),
	foreignTinNotRequired: z.boolean().default(false).meta({
		description:
			'The country of residence does not legally require a foreign tax identifying number',
	}),
};

function isPastBirthDate(value: string): boolean {
	return value >= EARLIEST_DATE_OF_BIRTH && new Date(value) <= new Date();
}

const dateOfBirth = z.iso
	.date('Enter a valid date')
	.refine(isPastBirthDate, {
		error: `Enter a date of birth between ${EARLIEST_DATE_OF_BIRTH} and today`,
	})
	.meta({ description: 'Date of birth' });

function hasValidUsTin(value: { tinType: UsTinType; tin: string }): boolean {
	return US_TIN_PATTERN[value.tinType].test(value.tin);
}

function hasUsState(value: { country: string; region?: string | null }) {
	return (
		value.country !== UNITED_STATES_COUNTRY || US_STATES.has(value.region ?? '')
	);
}

function hasUsZipCode(value: { country: string; postalCode?: string | null }) {
	return (
		value.country !== UNITED_STATES_COUNTRY ||
		US_ZIP_CODE_PATTERN.test(value.postalCode ?? '')
	);
}

function hasForeignTinAnswer(value: {
	foreignTin?: string | null;
	foreignTinNotRequired?: boolean;
}): boolean {
	return Boolean(value.foreignTin) !== (value.foreignTinNotRequired === true);
}

function whenReadable(shape: z.ZodRawShape) {
	const fields = z.object(shape);
	return (payload: z.core.ParsePayload): boolean =>
		fields.safeParse(payload.value).success;
}

const optionalString = z.string().nullish();

const foreignTinReadable = {
	foreignTin: optionalString,
	foreignTinNotRequired: z.boolean().optional(),
};

const US_STATE_ERROR = {
	error: 'Select a state or territory for a United States address',
	path: ['region'],
	when: whenReadable({ country: z.string(), region: optionalString }),
};

const US_ZIP_CODE_ERROR = {
	error: 'Enter a five-digit ZIP code or ZIP+4 for a United States address',
	path: ['postalCode'],
	when: whenReadable({ country: z.string(), postalCode: optionalString }),
};

const TIN_FORMAT_ERROR = {
	error: 'Enter a valid taxpayer identification number for the selected type',
	path: ['tin'],
	when: whenReadable({ tinType: z.enum(US_TIN_TYPES), tin: z.string() }),
};

const FOREIGN_TIN_ERROR = {
	error:
		'Enter the foreign tax ID, or confirm the country does not legally require one, not both',
	path: ['foreignTin'],
	when: whenReadable(foreignTinReadable),
};

const DATE_OF_BIRTH_ERROR = {
	error: 'Enter a date of birth when there is no foreign tax ID',
	path: ['dateOfBirth'],
	when: whenReadable({
		foreignTin: optionalString,
		dateOfBirth: optionalString,
	}),
};

export const w9Submission = z
	.strictObject({
		formKind: z.literal(TaxFormKind.W9),
		legalName: text(
			'Name',
			TAX_PROFILE_LIMITS.NAME,
			'Line 1: name of the entity or individual, as shown on the income tax return'
		),
		businessName: optionalText(
			'Business name',
			TAX_PROFILE_LIMITS.NAME,
			'Line 2: business name or disregarded entity name, if different'
		),
		classification: usTaxClassificationSchema,
		...addressShape,
		country: countryCode.meta({ description: 'Country of the address' }),
		...usTinShape,
		...signatureShape,
	})
	.refine(hasValidUsTin, TIN_FORMAT_ERROR)
	.refine(hasUsState, US_STATE_ERROR)
	.refine(hasUsZipCode, US_ZIP_CODE_ERROR);

export const w8benSubmission = z
	.strictObject({
		formKind: z.literal(TaxFormKind.W8BEN),
		legalName: text(
			'Name',
			TAX_PROFILE_LIMITS.NAME,
			'Line 1: name of the individual who is the beneficial owner'
		),
		citizenshipCountry: foreignCountryCode.meta({
			description:
				'Line 2: country of citizenship; a United States citizen signs a Form W-9 instead',
		}),
		...addressShape,
		country: foreignCountryCode.meta({
			description: 'Line 3: country of permanent residence',
		}),
		...foreignTinShape,
		dateOfBirth: dateOfBirth.nullable().optional(),
		...signatureShape,
		...capacityShape,
	})
	.refine(hasForeignTinAnswer, FOREIGN_TIN_ERROR)
	.refine(
		(value) => Boolean(value.foreignTin) || Boolean(value.dateOfBirth),
		DATE_OF_BIRTH_ERROR
	);

export const w8beneSubmission = z
	.strictObject({
		formKind: z.literal(TaxFormKind.W8BENE),
		legalName: text(
			'Name',
			TAX_PROFILE_LIMITS.NAME,
			'Line 1: name of the organization that is the beneficial owner'
		),
		entityCountry: foreignCountryCode.meta({
			description: 'Line 2: country of incorporation or organization',
		}),
		classification: foreignTaxClassificationSchema,
		...addressShape,
		country: foreignCountryCode.meta({
			description: 'Line 6: country of the permanent residence address',
		}),
		...foreignTinShape,
		...signatureShape,
		...capacityShape,
	})
	.refine(hasForeignTinAnswer, FOREIGN_TIN_ERROR);

export const TAX_SUBMISSIONS = {
	[TaxFormKind.W9]: w9Submission,
	[TaxFormKind.W8BEN]: w8benSubmission,
	[TaxFormKind.W8BENE]: w8beneSubmission,
} as const satisfies Record<TaxFormKind, z.ZodObject>;
