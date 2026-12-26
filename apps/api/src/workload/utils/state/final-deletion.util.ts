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
import { WorkloadConflictException } from '../../exceptions/workload-conflict.exception';

export function assertDeletionStaysFinal(
	current: Pick<Workload, 'desiredState'>,
	{ desiredState }: Partial<Workload>
): void {
	if (
		current.desiredState === WorkloadDesiredState.DESTROYED &&
		desiredState !== undefined &&
		desiredState !== WorkloadDesiredState.DESTROYED
	) {
		throw new WorkloadConflictException();
	}
}
