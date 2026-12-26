/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ENFORCED_STATE_SEPARATOR } from '../../constants/sanctions-enforcement.constants';
import type { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { OPEN_SANCTIONS_CASE_STATUSES } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';

const OPEN: ReadonlySet<SanctionsCaseStatus> = new Set(
	OPEN_SANCTIONS_CASE_STATUSES
);

export const RELEASABLE_SANCTIONS_CASE_STATUSES: ReadonlySet<SanctionsCaseStatus> =
	new Set([
		SanctionsCaseStatus.CLEARED,
		SanctionsCaseStatus.DELISTED,
		SanctionsCaseStatus.LICENSED,
	]);

export function caseIsOpen(found: Pick<SanctionsCase, 'status'>): boolean {
	return OPEN.has(found.status);
}

export function caseStopsService(
	found: Pick<SanctionsCase, 'status' | 'strength'>
): boolean {
	return (
		caseIsOpen(found) &&
		(found.strength === SanctionsCaseStrength.STRONG ||
			found.status !== SanctionsCaseStatus.PENDING_REVIEW)
	);
}

export function caseConfirmed(found: Pick<SanctionsCase, 'status'>): boolean {
	return found.status === SanctionsCaseStatus.CONFIRMED;
}

export function enforcedStateOf(
	found: Pick<SanctionsCase, 'status' | 'strength'>
): string {
	return `${found.status}${ENFORCED_STATE_SEPARATOR}${found.strength}`;
}
