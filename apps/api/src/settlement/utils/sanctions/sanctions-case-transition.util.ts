/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SanctionsCaseDecision } from '../../enums/sanctions/sanctions-case-decision.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';

const ALLOWED_FROM: Readonly<
	Record<SanctionsCaseDecision, readonly SanctionsCaseStatus[]>
> = {
	[SanctionsCaseDecision.CONFIRM]: [SanctionsCaseStatus.PENDING_REVIEW],
	[SanctionsCaseDecision.CLEAR]: [
		SanctionsCaseStatus.PENDING_REVIEW,
		SanctionsCaseStatus.CONFIRMED,
	],
	[SanctionsCaseDecision.DELIST]: [
		SanctionsCaseStatus.CONFIRMED,
		SanctionsCaseStatus.DELISTING_CANDIDATE,
	],
	[SanctionsCaseDecision.LICENSE]: [
		SanctionsCaseStatus.CONFIRMED,
		SanctionsCaseStatus.DELISTING_CANDIDATE,
	],
};

export const DECIDED_STATUS: Readonly<
	Record<SanctionsCaseDecision, SanctionsCaseStatus>
> = {
	[SanctionsCaseDecision.CONFIRM]: SanctionsCaseStatus.CONFIRMED,
	[SanctionsCaseDecision.CLEAR]: SanctionsCaseStatus.CLEARED,
	[SanctionsCaseDecision.DELIST]: SanctionsCaseStatus.DELISTED,
	[SanctionsCaseDecision.LICENSE]: SanctionsCaseStatus.LICENSED,
};

export function decisionAllowed(
	decision: SanctionsCaseDecision,
	status: SanctionsCaseStatus
): boolean {
	return ALLOWED_FROM[decision].includes(status);
}
