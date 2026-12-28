/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	throttleControls,
	type WorkloadAbuseControls,
} from '../../workload/services/runtime/workload-network-control.service';
import { ABUSE_THROTTLE, ABUSE_TIGHT_CAPS } from '../constants/abuse.constants';
import type { AbuseCase } from '../entities/abuse-case.entity';
import { isStoppedCaseStatus } from './abuse-ladder.util';

export function abuseCaseHolds(
	abuseCase: Pick<
		AbuseCase,
		'status' | 'pausedAt' | 'terminatedAt' | 'organizationSuspendedAt'
	>
): boolean {
	return (
		isStoppedCaseStatus(abuseCase.status) ||
		abuseCase.pausedAt !== null ||
		abuseCase.terminatedAt !== null ||
		abuseCase.organizationSuspendedAt !== null
	);
}

export function abuseCaseNetworkControls(
	abuseCase: Pick<
		AbuseCase,
		'throttledAt' | 'capsTightenedAt' | 'egressBlockedAt'
	>
): WorkloadAbuseControls | null {
	const throttled =
		abuseCase.throttledAt !== null || abuseCase.capsTightenedAt !== null;
	const blocked = abuseCase.egressBlockedAt !== null;
	if (!(throttled || blocked)) return null;
	return {
		...(throttled &&
			throttleControls(
				abuseCase.capsTightenedAt === null ? ABUSE_THROTTLE : ABUSE_TIGHT_CAPS
			)),
		...(blocked && { abuseEgressBlock: true }),
	};
}
