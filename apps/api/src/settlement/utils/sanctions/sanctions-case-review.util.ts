/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SANCTIONS_POSSIBLE_REVIEW_BUSINESS_DAYS } from '../../constants/sanctions.constants';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import type { SanctionsCaseSource } from '../../types/sanctions.types';
import { addBusinessDays, addBusinessHours } from './business-time.util';
import { strongerStrength } from './sanctions-strength.util';

export function reviewDueAt(
	strength: SanctionsCaseStrength,
	openedAt: Date,
	strongReviewHours: number
): Date {
	return strength === SanctionsCaseStrength.STRONG
		? addBusinessHours(openedAt, strongReviewHours)
		: addBusinessDays(openedAt, SANCTIONS_POSSIBLE_REVIEW_BUSINESS_DAYS);
}

export function mergedSources(
	stored: readonly SanctionsCaseSource[],
	found: readonly SanctionsCaseSource[]
): SanctionsCaseSource[] {
	const byEntry = new Map(
		stored.map((source) => [`${source.source}:${source.entryId}`, source])
	);
	for (const source of found) {
		const key = `${source.source}:${source.entryId}`;
		const known = byEntry.get(key);
		const current =
			known &&
			known.contentHash === source.contentHash &&
			known.score >= source.score
				? known
				: source;
		byEntry.set(
			key,
			known
				? {
						...current,
						strength: strongerStrength(known.strength, source.strength),
					}
				: source
		);
	}
	return [...byEntry.values()];
}
