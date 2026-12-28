/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingProfile } from '../../entities/billing-profile.entity';
import { CountryEvidence } from '../../enums/country-evidence.enum';

export type CountryEvidenceProfile = Pick<
	BillingProfile,
	'country' | 'ipCountryAtDeclaration'
>;

export function countryEvidenceOf(
	profile: CountryEvidenceProfile
): CountryEvidence {
	if (profile.ipCountryAtDeclaration === null) return CountryEvidence.SINGLE;
	return profile.ipCountryAtDeclaration === profile.country
		? CountryEvidence.CONFIRMED
		: CountryEvidence.CONFLICTING;
}

export function conflictingIpCountry(
	profile: CountryEvidenceProfile
): string | null {
	return countryEvidenceOf(profile) === CountryEvidence.CONFLICTING
		? profile.ipCountryAtDeclaration
		: null;
}

export function evidencedCountries(profile: CountryEvidenceProfile): string[] {
	const conflicting = conflictingIpCountry(profile);
	return conflicting ? [profile.country, conflicting] : [profile.country];
}

export function supersedesCountryEvidence(
	existing: CountryEvidenceProfile,
	ipCountry: string | null
): boolean {
	return (
		ipCountry === existing.country &&
		countryEvidenceOf(existing) !== CountryEvidence.CONFIRMED
	);
}
