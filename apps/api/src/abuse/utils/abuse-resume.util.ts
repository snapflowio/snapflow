/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { addDays } from '../../common/utils/time.util';
import { REPEAT_ABUSE } from '../constants/abuse-automation.constants';
import type { AbuseCase } from '../entities/abuse-case.entity';
import { repeatedAbuse } from '../queries/abuse-automation.query';
import { isStoppedCaseStatus } from './abuse-ladder.util';

export async function resumeAvailableAt(
	manager: EntityManager,
	abuseCase: AbuseCase
): Promise<Date | null> {
	const { status, manual, suspendedAt, terminatedAt } = abuseCase;
	if (
		!isStoppedCaseStatus(status) ||
		manual ||
		suspendedAt === null ||
		terminatedAt !== null
	) {
		return null;
	}
	if (abuseCase.organizationSuspendedAt !== null) {
		return addDays(
			abuseCase.organizationSuspendedAt,
			REPEAT_ABUSE.suspensionDays
		);
	}
	const { incidentDays } = await repeatedAbuse(
		manager,
		abuseCase.organizationId,
		suspendedAt
	);
	const waits = REPEAT_ABUSE.resumeWaitDaysByIncident;
	const waitDays =
		waits[Math.min(Math.max(incidentDays, 1), waits.length) - 1] ?? 0;
	return addDays(suspendedAt, waitDays);
}
