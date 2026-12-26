/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	TinType,
	US_TIN_TYPES,
	type UsTinType,
} from '@snapflow/schemas/marketplace/enums/tin-type.enum';
import {
	CORRECTED_COPY_MARK,
	type FiledInformationReturn,
	INFORMATION_RETURN_DEFINITIONS,
	RECIPIENT_COPY_LEGEND,
} from '../constants/information-return.constants';
import {
	DEFAULT_INFORMATION_RETURN,
	EMPLOYER_ID_PREFIX_DIGITS,
} from '../constants/tax.constants';
import {
	ELECTRONIC_DELIVERY_DISCLOSURE,
	TAX_FORM_DEFINITIONS,
} from '../constants/tax-form.constants';
import type { HostTaxForm } from '../entities/host-tax-form.entity';
import type { HostTaxYear } from '../entities/host-tax-year.entity';
import { InformationReturn } from '../enums/information-return.enum';
import { TaxFilingStatus } from '../enums/tax-filing-status.enum';
import type {
	TaxDocumentContent,
	TaxDocumentRow,
	TaxPayer,
} from '../types/tax-document.types';
import type { TaxRecipientSnapshot } from '../types/tax-recipient.types';

const MICRO_USD_PER_CENT = 10_000n;
const HALF_CENT_MICRO_USD = 5_000n;
const CENTS_PER_DOLLAR = 100n;
const CENT_DIGITS = 2;
const NOT_GIVEN = 'Not given';
const YES = 'Yes';
const NO = 'No';

const MASKED_TIN: Readonly<Record<TinType, (last4: string) => string>> = {
	[TinType.SSN]: (last4) => `***-**-${last4}`,
	[TinType.ITIN]: (last4) => `***-**-${last4}`,
	[TinType.EIN]: (last4) => `**-***${last4}`,
	[TinType.FOREIGN]: (last4) => `****${last4}`,
	[TinType.NONE]: () => NOT_GIVEN,
};

const TIN_TYPE_LABEL: Readonly<Record<TinType, string>> = {
	[TinType.SSN]: 'Social Security number',
	[TinType.ITIN]: 'Individual taxpayer identification number',
	[TinType.EIN]: 'Employer identification number',
	[TinType.FOREIGN]: 'Foreign tax identifying number',
	[TinType.NONE]: 'None',
};

export function usdCents(microUsd: bigint): string {
	const cents = (microUsd + HALF_CENT_MICRO_USD) / MICRO_USD_PER_CENT;
	const fraction = (cents % CENTS_PER_DOLLAR)
		.toString()
		.padStart(CENT_DIGITS, '0');
	return `${cents / CENTS_PER_DOLLAR}.${fraction}`;
}

export function employerIdDisplay(employerId: string): string {
	return `${employerId.slice(0, EMPLOYER_ID_PREFIX_DIGITS)}-${employerId.slice(EMPLOYER_ID_PREFIX_DIGITS)}`;
}

export function maskedTin(type: TinType | null, last4: string | null): string {
	return type && last4 ? MASKED_TIN[type](last4) : NOT_GIVEN;
}

export function usTinType(
	recipient: Pick<TaxRecipientSnapshot, 'tinType'> | null
): UsTinType | null {
	return US_TIN_TYPES.find((type) => type === recipient?.tinType) ?? null;
}

export function addressLines(
	source: Pick<
		HostTaxForm,
		| 'addressLine1'
		| 'addressLine2'
		| 'city'
		| 'region'
		| 'postalCode'
		| 'country'
	>
): string {
	return [
		source.addressLine1,
		source.addressLine2,
		[source.city, source.region, source.postalCode].filter(Boolean).join(' '),
		source.country,
	]
		.filter(Boolean)
		.join(', ');
}

function optional(value: string | null): string {
	return value ?? NOT_GIVEN;
}

function identityRows(profile: HostTaxForm): TaxDocumentRow[] {
	const rows: TaxDocumentRow[] = [{ label: 'Name', value: profile.legalName }];
	if (profile.businessName) {
		rows.push({ label: 'Business name', value: profile.businessName });
	}
	if (profile.federalTaxClassification) {
		rows.push({
			label: 'Tax classification',
			value: profile.federalTaxClassification,
		});
	}
	if (profile.citizenshipCountry) {
		rows.push({
			label: 'Country of citizenship',
			value: profile.citizenshipCountry,
		});
	}
	if (profile.entityCountry) {
		rows.push({
			label: 'Country of incorporation',
			value: profile.entityCountry,
		});
	}
	rows.push({ label: 'Address', value: addressLines(profile) });
	rows.push({
		label: TIN_TYPE_LABEL[profile.tinType],
		value: maskedTin(profile.tinType, profile.tinLast4),
		monospace: true,
	});
	if (profile.foreignTinNotRequired) {
		rows.push({
			label: 'Foreign TIN not legally required',
			value: YES,
		});
	}
	if (profile.dateOfBirth) {
		rows.push({ label: 'Date of birth', value: profile.dateOfBirth });
	}
	return rows;
}

export function signedFormContent(
	profile: HostTaxForm,
	requester: string,
	now: Date
): TaxDocumentContent {
	const definition = TAX_FORM_DEFINITIONS[profile.formKind];
	return {
		key: profile.organizationId,
		title: definition.title,
		subtitle: `${definition.revision}. Requester: ${requester}`,
		issuer: requester,
		createdAt: now,
		sections: [
			{ heading: 'Taxpayer', rows: identityRows(profile), paragraphs: [] },
			{
				heading: 'Certification',
				rows: [],
				paragraphs: [
					...definition.certification,
					...(definition.capacityStatement
						? [definition.capacityStatement]
						: []),
				],
			},
			{
				heading: 'Electronic signature',
				rows: [
					{ label: 'Signed by', value: profile.signerName },
					{ label: 'Capacity', value: optional(profile.signerCapacity) },
					{ label: 'Signed at (UTC)', value: profile.signedAt.toISOString() },
					{
						label: 'Signed from IP address',
						value: optional(profile.signatureIp),
						monospace: true,
					},
					{
						label: 'Certification version',
						value: profile.perjuryCertificationVersion,
						monospace: true,
					},
					{
						label: 'Electronic Form 1099 delivery',
						value: profile.electronicDeliveryConsentAt ? YES : NO,
					},
				],
				paragraphs: profile.electronicDeliveryConsentAt
					? ELECTRONIC_DELIVERY_DISCLOSURE
					: [],
			},
		],
		footer: `${requester} · ${definition.revision}`,
	};
}

export function reportableMicroUsd(
	row: Pick<HostTaxYear, 'postedMicroUsd' | 'reducedMicroUsd'>
): bigint {
	const amount = BigInt(row.postedMicroUsd) - BigInt(row.reducedMicroUsd);
	return amount > 0n ? amount : 0n;
}

export function filedInformationReturn(
	row: Pick<HostTaxYear, 'informationReturn'>
): FiledInformationReturn {
	return row.informationReturn === InformationReturn.NONE
		? DEFAULT_INFORMATION_RETURN
		: row.informationReturn;
}

export type RecipientCopyReturn = Pick<
	HostTaxYear,
	| 'organizationId'
	| 'year'
	| 'informationReturn'
	| 'postedMicroUsd'
	| 'reducedMicroUsd'
	| 'recipient'
>;

export function returnCorrected(
	row: Pick<HostTaxYear, 'filingStatus'>
): boolean {
	return row.filingStatus === TaxFilingStatus.CORRECTED;
}

export function recipientCopyContent(
	row: RecipientCopyReturn,
	corrected: boolean,
	payer: TaxPayer,
	now: Date
): TaxDocumentContent {
	const informationReturn = filedInformationReturn(row);
	const definition = INFORMATION_RETURN_DEFINITIONS[informationReturn];
	const title = `${definition.title}, ${row.year}`;
	return {
		key: `${row.organizationId}:${informationReturn}`,
		title: corrected ? `${CORRECTED_COPY_MARK} ${title}` : title,
		subtitle: `OMB No. ${definition.ombNumber}. ${RECIPIENT_COPY_LEGEND[0]}`,
		issuer: payer.name,
		createdAt: now,
		sections: [
			{
				heading: 'Payer',
				rows: [
					{
						label: "Payer's name and address",
						value: `${payer.name}, ${payer.address}`,
					},
					{ label: "Payer's telephone", value: optional(payer.phone) },
					{
						label: "Payer's TIN",
						value: employerIdDisplay(payer.tin),
						monospace: true,
					},
				],
				paragraphs: [],
			},
			{
				heading: 'Recipient',
				rows: [
					{
						label: "Recipient's name",
						value: optional(row.recipient?.legalName ?? null),
					},
					{
						label: 'Address',
						value: row.recipient ? addressLines(row.recipient) : NOT_GIVEN,
					},
					{
						label: "Recipient's TIN",
						value: maskedTin(
							usTinType(row.recipient),
							row.recipient?.tinLast4 ?? null
						),
						monospace: true,
					},
					{
						label: 'Account number',
						value: row.organizationId,
						monospace: true,
					},
				],
				paragraphs: [],
			},
			{
				heading: 'Amounts',
				rows: [
					{
						label: definition.amountBox,
						value: `$${usdCents(reportableMicroUsd(row))}`,
					},
					{
						label: 'Box 4, Federal income tax withheld',
						value: `$${usdCents(0n)}`,
					},
				],
				paragraphs: RECIPIENT_COPY_LEGEND.slice(1),
			},
		],
		footer: `${definition.formType} ${row.year} · Copy B`,
	};
}
