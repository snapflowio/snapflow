/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { type AdminOrganization, CountryEvidence } from '@snapflow/api-client';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import { countryName } from '#lib/features/locations/lib/countries.ts';

export type BillingCountry = NonNullable<AdminOrganization['billingCountry']>;

interface CountryEvidencePresentation {
	label: string;
	variant: BadgeVariant;
	info: string;
}

export const COUNTRY_EVIDENCE = {
	[CountryEvidence.Confirmed]: {
		label: 'Confirmed',
		variant: 'success',
		info: 'The declared country and the country of the IP address agree.',
	},
	[CountryEvidence.Conflicting]: {
		label: 'Conflicting',
		variant: 'neutral',
		info: 'The declared country and the country of the IP address differ. A VPN or travel is a common cause, so this is not a sign of fraud. VAT is charged when either country charges it and both countries are screened.',
	},
	[CountryEvidence.Single]: {
		label: 'Single',
		variant: 'outline',
		info: 'The IP address could not be located, so the declared country stands alone.',
	},
} as const satisfies Record<CountryEvidence, CountryEvidencePresentation>;

export const IP_COUNTRY_UNKNOWN = 'Could not be located';

export function countryLabel(code: string): string {
	return `${countryName(code)} (${code})`;
}

export function ipCountryLabel(billingCountry: BillingCountry): string | null {
	if (billingCountry.ipCountry === null) return null;
	const country = countryLabel(billingCountry.ipCountry);
	return billingCountry.ipRegion
		? `${country}, ${billingCountry.ipRegion}`
		: country;
}
