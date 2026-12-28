/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { EARNINGS_PLAN_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { EARNINGS_POSTING } from '../../constants/earnings.constants';
import { EarningsPosting } from '../../entities/earnings/earnings-posting.entity';
import { EarningsPostingStatus } from '../../enums/earnings/earnings-posting-status.enum';

const IN_FLIGHT_STATUSES = [
	EarningsPostingStatus.PENDING,
	EarningsPostingStatus.SENT,
];

export interface PlannedSubjects {
	chargeIds: readonly string[];
	hostOffsetIds: readonly string[];
}

export function lockEarningsPlan(manager: EntityManager): Promise<void> {
	return lockAdvisoryKey(
		manager,
		EARNINGS_POSTING.PLAN_LOCK_KEY,
		EARNINGS_PLAN_LOCK_NAMESPACE
	);
}

export async function anyPostingInFlight(
	manager: EntityManager
): Promise<boolean> {
	return (
		(await manager.count(EarningsPosting, {
			status: { $in: IN_FLIGHT_STATUSES },
		})) > 0
	);
}

export async function postingInFlightFor(
	manager: EntityManager,
	subjects: PlannedSubjects
): Promise<boolean> {
	if (subjects.chargeIds.length === 0 && subjects.hostOffsetIds.length === 0) {
		return false;
	}
	const chargeIds = new Set(subjects.chargeIds);
	const hostOffsetIds = new Set(subjects.hostOffsetIds);
	const postings = await manager.find(
		EarningsPosting,
		{ status: { $in: IN_FLIGHT_STATUSES } },
		{ fields: ['plan'] }
	);
	return postings.some(({ plan }) =>
		plan.some(
			({ allocations, offsets }) =>
				allocations.some(({ chargeId }) => chargeIds.has(chargeId)) ||
				offsets.some(({ hostOffsetId }) => hostOffsetIds.has(hostOffsetId))
		)
	);
}
