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
	TaxFormKind,
	TaxProfileStatus,
	TinType,
	UsTaxClassification,
	UsTinType,
} from '@snapflow/api-client';
import { UNITED_STATES_COUNTRY } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { COUNTRY_OPTIONS } from '#lib/features/locations/lib/countries.ts';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';

const TIN_MASK = '•••• ';

const LAST_VALID_DAY_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	dateStyle: 'medium',
	timeZone: 'UTC',
});

export function taxFormLastValidDay(expiresAt: string): string {
	return LAST_VALID_DAY_FORMAT.format(new Date(Date.parse(expiresAt) - 1));
}

export const TAX_PROFILE_STATUS_LABELS = {
	[TaxProfileStatus.None]: 'Not on file',
	[TaxProfileStatus.Requested]: 'Requested',
	[TaxProfileStatus.Submitted]: 'On file',
	[TaxProfileStatus.Invalid]: 'Needs a new form',
	[TaxProfileStatus.Expired]: 'Expired',
} as const satisfies Record<TaxProfileStatus, string>;

export const TAX_PROFILE_STATUS_STATES = {
	[TaxProfileStatus.None]: 'idle',
	[TaxProfileStatus.Requested]: 'requires_action',
	[TaxProfileStatus.Submitted]: 'active',
	[TaxProfileStatus.Invalid]: 'failed',
	[TaxProfileStatus.Expired]: 'failed',
} as const satisfies Record<TaxProfileStatus, string>;

export const TAX_FORM_KIND_LABELS = {
	[TaxFormKind.W9]: 'Form W-9',
	[TaxFormKind.W8Ben]: 'Form W-8BEN',
	[TaxFormKind.W8Bene]: 'Form W-8BEN-E',
} as const satisfies Record<TaxFormKind, string>;

export const TAX_FORM_KIND_DESCRIPTIONS = {
	[TaxFormKind.W9]:
		'US citizen, resident alien, or a company or partnership formed in the United States',
	[TaxFormKind.W8Ben]: 'Individual who is not a US person',
	[TaxFormKind.W8Bene]: 'Company or other entity that is not a US person',
} as const satisfies Record<TaxFormKind, string>;

export const TIN_TYPE_LABELS = {
	[TinType.Ssn]: 'SSN',
	[TinType.Ein]: 'EIN',
	[TinType.Itin]: 'ITIN',
	[TinType.Foreign]: 'Foreign TIN',
	[TinType.None]: 'None',
} as const satisfies Record<TinType, string>;

export const US_TAX_CLASSIFICATION_LABELS = {
	[UsTaxClassification.Individual]:
		'Individual, sole proprietor or single-member LLC',
	[UsTaxClassification.CCorporation]: 'C corporation',
	[UsTaxClassification.SCorporation]: 'S corporation',
	[UsTaxClassification.Partnership]: 'Partnership',
	[UsTaxClassification.TrustEstate]: 'Trust or estate',
	[UsTaxClassification.LlcCCorporation]: 'LLC taxed as a C corporation',
	[UsTaxClassification.LlcSCorporation]: 'LLC taxed as an S corporation',
	[UsTaxClassification.LlcPartnership]: 'LLC taxed as a partnership',
} as const satisfies Record<UsTaxClassification, string>;

export const FOREIGN_TAX_CLASSIFICATION_LABELS = {
	[ForeignTaxClassification.Corporation]: 'Corporation',
	[ForeignTaxClassification.DisregardedEntity]: 'Disregarded entity',
	[ForeignTaxClassification.Partnership]: 'Partnership',
	[ForeignTaxClassification.SimpleTrust]: 'Simple trust',
	[ForeignTaxClassification.GrantorTrust]: 'Grantor trust',
	[ForeignTaxClassification.ComplexTrust]: 'Complex trust',
	[ForeignTaxClassification.Estate]: 'Estate',
	[ForeignTaxClassification.Government]: 'Foreign government',
	[ForeignTaxClassification.CentralBank]: 'Central bank of issue',
	[ForeignTaxClassification.TaxExemptOrganization]: 'Tax-exempt organization',
	[ForeignTaxClassification.PrivateFoundation]: 'Private foundation',
	[ForeignTaxClassification.InternationalOrganization]:
		'International organization',
} as const satisfies Record<ForeignTaxClassification, string>;

export const US_TAX_CLASSIFICATION_OPTIONS = Object.values(
	UsTaxClassification
).map((value) => ({ value, label: US_TAX_CLASSIFICATION_LABELS[value] }));

export const FOREIGN_TAX_CLASSIFICATION_OPTIONS = Object.values(
	ForeignTaxClassification
).map((value) => ({ value, label: FOREIGN_TAX_CLASSIFICATION_LABELS[value] }));

export const US_TIN_TYPE_OPTIONS = Object.values(UsTinType).map((value) => ({
	value,
	label: TIN_TYPE_LABELS[value],
}));

export const FOREIGN_COUNTRY_OPTIONS = COUNTRY_OPTIONS.filter(
	(option) => option.value !== UNITED_STATES_COUNTRY
);

export interface TaxFormNotice {
	title: string;
	description: string;
}

const TAX_FORM_NOTICES = {
	[TaxProfileStatus.None]: {
		title: 'Tax form needed',
		description:
			'Sign a tax form so Snapflow can keep posting your earnings past the yearly reporting threshold.',
	},
	[TaxProfileStatus.Requested]: {
		title: 'Tax form needed',
		description:
			'Your earnings are close to the yearly reporting threshold. Sign a tax form so they keep posting.',
	},
	[TaxProfileStatus.Submitted]: {
		title: 'Tax form expired',
		description:
			'Your Form W-8 has expired. Sign a new one so earnings keep posting.',
	},
	[TaxProfileStatus.Invalid]: {
		title: 'New tax form needed',
		description:
			'Staff marked the form on file as invalid. Sign a new one so earnings keep posting.',
	},
	[TaxProfileStatus.Expired]: {
		title: 'Tax form expired',
		description:
			'Your Form W-8 has expired. Sign a new one so earnings keep posting.',
	},
} as const satisfies Record<TaxProfileStatus, TaxFormNotice>;

export function taxFormNotice(status: TaxProfileStatus): TaxFormNotice {
	return TAX_FORM_NOTICES[status];
}

export function maskedTin(profile: HostTaxProfile): string | null {
	return profile.tinLast4 ? `${TIN_MASK}${profile.tinLast4}` : null;
}

export function isSigned(profile: HostTaxProfile): boolean {
	return profile.signedAt !== null;
}
