/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ForeignTaxClassification,
	type HostTaxProfile,
	type HostTaxProfileSubmission,
	TaxFormKind,
	UsTaxClassification,
	UsTinType,
} from '@snapflow/api-client';
import { UNITED_STATES_COUNTRY } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { TAX_SUBMISSIONS } from '@snapflow/schemas/marketplace/schemas/tax-profile.schema';
import * as z from 'zod';

const text = z.string().trim();

export const taxFormSchema = z
	.object({
		formKind: z.enum(TaxFormKind),
		legalName: text,
		businessName: text,
		usClassification: z.enum(UsTaxClassification),
		entityClassification: z.enum(ForeignTaxClassification),
		citizenshipCountry: z.string(),
		entityCountry: z.string(),
		addressLine1: text,
		addressLine2: text,
		city: text,
		region: text,
		postalCode: text,
		country: z.string(),
		tinType: z.enum(UsTinType),
		tin: text,
		foreignTin: text,
		foreignTinNotRequired: z.boolean(),
		dateOfBirth: z.string(),
		signerName: text,
		signerCapacity: text,
		perjuryCertified: z.boolean(),
		capacityCertified: z.boolean(),
		electronicDeliveryConsent: z.boolean(),
	})
	.superRefine((values, context) => {
		for (const [field, message] of formIssues(values)) {
			context.addIssue({ code: 'custom', path: [field], message });
		}
	});

export type TaxFormValues = z.input<typeof taxFormSchema>;
export type TaxFormData = z.output<typeof taxFormSchema>;
export type TaxFormField = keyof TaxFormValues;

type FormIssue = readonly [TaxFormField, string];

export function signsForEntity(kind: TaxFormKind): boolean {
	return kind === TaxFormKind.W8Bene;
}

export function usesUsTin(kind: TaxFormKind): boolean {
	return kind === TaxFormKind.W9;
}

export function usesForeignTin(kind: TaxFormKind): boolean {
	return kind !== TaxFormKind.W9;
}

export function hasUsAddress(
	values: Pick<TaxFormValues, 'formKind' | 'country'>
): boolean {
	return (
		values.formKind === TaxFormKind.W9 &&
		values.country === UNITED_STATES_COUNTRY
	);
}

export function taxFormValues(profile: HostTaxProfile): TaxFormValues {
	return {
		formKind: profile.formKind ?? TaxFormKind.W9,
		legalName: profile.legalName ?? '',
		businessName: '',
		usClassification: UsTaxClassification.Individual,
		entityClassification: ForeignTaxClassification.Corporation,
		citizenshipCountry: '',
		entityCountry: '',
		addressLine1: '',
		addressLine2: '',
		city: '',
		region: '',
		postalCode: '',
		country: profile.country ?? '',
		tinType: UsTinType.Ssn,
		tin: '',
		foreignTin: '',
		foreignTinNotRequired: false,
		dateOfBirth: '',
		signerName: '',
		signerCapacity: '',
		perjuryCertified: false,
		capacityCertified: false,
		electronicDeliveryConsent: false,
	};
}

export const TAX_FORM_SECRET_DEFAULTS = {
	tin: '',
	foreignTin: '',
	foreignTinNotRequired: false,
	dateOfBirth: '',
} as const satisfies Partial<TaxFormValues>;

const TAX_FORM_FIELDS = Object.keys(taxFormSchema.shape) as TaxFormField[];

const CLASSIFICATION_PROPERTY = 'classification';

const CLASSIFICATION_FIELDS = {
	[TaxFormKind.W9]: 'usClassification',
	[TaxFormKind.W8Ben]: null,
	[TaxFormKind.W8Bene]: 'entityClassification',
} as const satisfies Record<TaxFormKind, TaxFormField | null>;

export function taxFormProperties(
	kind: TaxFormKind
): Partial<Record<string, TaxFormField>> {
	const classification = CLASSIFICATION_FIELDS[kind];
	return {
		...Object.fromEntries(TAX_FORM_FIELDS.map((field) => [field, field])),
		...(classification ? { [CLASSIFICATION_PROPERTY]: classification } : {}),
	};
}

function emptyAsNull(value: string): string | null {
	return value.length > 0 ? value : null;
}

function addressAnswers(values: TaxFormData) {
	return {
		addressLine1: values.addressLine1,
		addressLine2: emptyAsNull(values.addressLine2),
		city: values.city,
		region: emptyAsNull(values.region),
		postalCode: emptyAsNull(values.postalCode),
		country: values.country,
	};
}

function signatureAnswers(values: TaxFormData) {
	return {
		signerName: values.signerName,
		signerCapacity: emptyAsNull(values.signerCapacity),
		perjuryCertified: values.perjuryCertified,
		electronicDeliveryConsent: values.electronicDeliveryConsent,
	};
}

function foreignTinAnswers(values: TaxFormData) {
	return {
		foreignTin: values.foreignTinNotRequired
			? null
			: emptyAsNull(values.foreignTin),
		foreignTinNotRequired: values.foreignTinNotRequired,
	};
}

function taxFormAnswers(values: TaxFormData) {
	switch (values.formKind) {
		case TaxFormKind.W9:
			return {
				formKind: values.formKind,
				legalName: values.legalName,
				businessName: emptyAsNull(values.businessName),
				classification: values.usClassification,
				...addressAnswers(values),
				tinType: values.tinType,
				tin: values.tin,
				...signatureAnswers(values),
			};
		case TaxFormKind.W8Ben:
			return {
				formKind: values.formKind,
				legalName: values.legalName,
				citizenshipCountry: values.citizenshipCountry,
				...addressAnswers(values),
				...foreignTinAnswers(values),
				dateOfBirth: emptyAsNull(values.dateOfBirth),
				...signatureAnswers(values),
				capacityCertified: values.capacityCertified,
			};
		case TaxFormKind.W8Bene:
			return {
				formKind: values.formKind,
				legalName: values.legalName,
				entityCountry: values.entityCountry,
				classification: values.entityClassification,
				...addressAnswers(values),
				...foreignTinAnswers(values),
				...signatureAnswers(values),
				capacityCertified: values.capacityCertified,
			};
	}
}

function formIssues(values: TaxFormData): FormIssue[] {
	const result = TAX_SUBMISSIONS[values.formKind].safeParse(
		taxFormAnswers(values)
	);
	if (result.success) return [];
	const fields = taxFormProperties(values.formKind);
	return result.error.issues.flatMap((issue) => {
		const field = fields[String(issue.path[0])];
		return field ? [[field, issue.message] as const] : [];
	});
}

export function taxFormBody(values: TaxFormData): HostTaxProfileSubmission {
	return TAX_SUBMISSIONS[values.formKind].parse(taxFormAnswers(values));
}

export function taxFormIdentityFields(
	kind: TaxFormKind
): readonly TaxFormField[] {
	return [
		'legalName',
		'businessName',
		'usClassification',
		'entityClassification',
		'citizenshipCountry',
		'entityCountry',
		...(usesUsTin(kind) ? (['tinType', 'tin'] as const) : []),
		...(usesForeignTin(kind) ? (['foreignTin'] as const) : []),
		'dateOfBirth',
	];
}

export const TAX_FORM_ADDRESS_FIELDS: readonly TaxFormField[] = [
	'addressLine1',
	'addressLine2',
	'city',
	'region',
	'postalCode',
	'country',
];

export const TAX_FORM_SIGNATURE_FIELDS: readonly TaxFormField[] = [
	'signerName',
	'signerCapacity',
	'perjuryCertified',
	'capacityCertified',
	'electronicDeliveryConsent',
];
