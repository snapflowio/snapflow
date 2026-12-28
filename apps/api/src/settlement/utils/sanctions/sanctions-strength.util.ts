/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import { SanctionsStatus } from '../../enums/sanctions/sanctions-status.enum';
import type {
	SanctionsMatch,
	SanctionsMatchStrength,
	SanctionsScreening,
} from '../../types/sanctions.types';

const STRENGTH_RANK: Readonly<Record<SanctionsCaseStrength, number>> = {
	[SanctionsCaseStrength.REGION]: 0,
	[SanctionsCaseStrength.POSSIBLE]: 1,
	[SanctionsCaseStrength.STRONG]: 2,
};

export function strongerStrength<Strength extends SanctionsCaseStrength>(
	left: Strength,
	right: Strength
): Strength {
	return STRENGTH_RANK[right] > STRENGTH_RANK[left] ? right : left;
}

export function strengthCovers(
	decided: SanctionsCaseStrength,
	found: SanctionsCaseStrength
): boolean {
	return STRENGTH_RANK[decided] >= STRENGTH_RANK[found];
}

export function screeningOf(
	matches: readonly SanctionsMatch[]
): SanctionsScreening {
	const strength = matches.reduce<SanctionsMatchStrength | null>(
		(strongest, match) =>
			strongest === null
				? match.strength
				: strongerStrength(strongest, match.strength),
		null
	);
	return { strength, matches };
}

export function sanctionsStatusOf(
	screening: SanctionsScreening
): SanctionsStatus {
	return screening.strength ?? SanctionsStatus.CLEAR;
}

export function walletFlagged(status: SanctionsStatus): boolean {
	return (
		status === SanctionsStatus.STRONG || status === SanctionsStatus.POSSIBLE
	);
}
