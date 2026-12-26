/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadLifecycle } from '../../enums/workload-lifecycle.enum';
import { WorkloadAbuseHoldException } from '../../exceptions/workload-abuse-hold.exception';
import { WorkloadAbuseRestrictedException } from '../../exceptions/workload-abuse-restricted.exception';

type StartFields = Pick<Workload, 'desiredState' | 'runtimeLifecycle'>;

export function startsRuntime(
	previous: StartFields,
	next: StartFields
): boolean {
	return (
		(next.desiredState === WorkloadDesiredState.STARTED &&
			previous.desiredState !== WorkloadDesiredState.STARTED) ||
		(next.runtimeLifecycle === WorkloadLifecycle.STARTED &&
			previous.runtimeLifecycle !== WorkloadLifecycle.STARTED)
	);
}

export function assertAbuseHoldAllowsStart(
	previous: StartFields,
	next: StartFields & Pick<Workload, 'abuseHold'>
): void {
	if (next.abuseHold && startsRuntime(previous, next)) {
		throw new WorkloadAbuseHoldException();
	}
}

export function assertWorkloadCopyAllowed(
	workload: Pick<Workload, 'abuseHold' | 'abuseEgressBlock'>
): void {
	if (workload.abuseHold || workload.abuseEgressBlock) {
		throw new WorkloadAbuseRestrictedException();
	}
}
