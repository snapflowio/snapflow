/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import type { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { countryCodes } from './country-code.util';
import { bestNameScore } from './name-match.util';
import { normalizedNames } from './name-normalize.util';

export interface MatchEvidence {
	readonly matchedName: string | null;
	readonly sharedCountries: string[];
}

const NO_EVIDENCE: MatchEvidence = { matchedName: null, sharedCountries: [] };

export function matchEvidence(
	subject: Pick<SanctionsSubject, 'names' | 'countries'> | null,
	party: Pick<SanctionedParty, 'names' | 'nationalities' | 'countries'> | null
): MatchEvidence {
	if (!subject || !party) return NO_EVIDENCE;
	const screened = normalizedNames(subject.names);
	let matchedName: string | null = null;
	let best = 0;
	for (const name of party.names) {
		const score = bestNameScore(screened, normalizedNames([name]));
		if (score > best) {
			best = score;
			matchedName = name;
		}
	}
	const listed = new Set([...party.nationalities, ...party.countries]);
	return {
		matchedName,
		sharedCountries: countryCodes(subject.countries).filter((country) =>
			listed.has(country)
		),
	};
}
