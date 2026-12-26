/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';

export function isStarted({ state }: Workload): boolean {
	return state === WorkloadState.STARTED;
}

export function isReady(workload: Workload): boolean {
	return isStarted(workload) && workload.workloadReady;
}
